'use strict';
// Host observations only: no shell, environment dump, device capture or privileged debugfs.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const SYSTEM_PATHS = ['/usr/bin', '/bin', '/usr/sbin', '/sbin', '/usr/local/bin', '/usr/local/sbin'];
const TOOL_NAMES = ['bash', 'sh', 'python3', 'git', 'cmake', 'make', 'ninja', 'gcc', 'g++',
  'clang', 'clang++', 'pkg-config', 'ssh', 'rsync', 'tar', 'timeout', 'systemctl',
  'bwrap', 'unshare', 'ffmpeg', 'v4l2-ctl'];
const reason = error => typeof error?.code === 'string' ? error.code : 'READ_FAILED';
const unavailable = (source, why, extra = {}) => ({ available: false, source, reason: why, ...extra });
const round = value => Math.round(value * 100) / 100;
const safeText = (value, limit = 128) => value.replace(/[\x00-\x1f\x7f]/g, '').slice(0, limit);
const bytesValue = value => value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value.toString();

async function readText(file, maxBytes = 16384) {
  const handle = await fs.open(file, 'r');
  try {
    const buffer = Buffer.alloc(maxBytes + 1);
    let length = 0;
    while (length < buffer.length) {
      const read = await handle.read(buffer, length, buffer.length - length, null);
      if (!read.bytesRead) break;
      length += read.bytesRead;
    }
    if (length > maxBytes) throw Object.assign(new Error('READ_LIMIT'), { code: 'READ_LIMIT' });
    return buffer.subarray(0, length).toString('utf8').trim();
  } finally { await handle.close(); }
}

async function namesIn(directory, pattern, limit = 128) {
  const names = [];
  let scanned = 0, truncated = false;
  const directoryHandle = await fs.opendir(directory);
  for await (const entry of directoryHandle) {
    if (++scanned > 4096) { truncated = true; break; }
    if (!pattern.test(entry.name)) continue;
    if (names.length >= limit) { truncated = true; break; }
    names.push(entry.name);
  }
  return { names: names.sort(), truncated };
}

async function numericFile(file) {
  try {
    const text = await readText(file, 256);
    if (!/^\d+$/.test(text)) return unavailable(file, 'INVALID_NUMERIC_VALUE');
    const value = Number(text);
    if (!Number.isSafeInteger(value)) return unavailable(file, 'NUMERIC_VALUE_OUT_OF_RANGE');
    return { available: true, source: file, value };
  } catch (error) { return unavailable(file, reason(error)); }
}

async function platformInfo() {
  const result = { available: true, source: 'node:os and /etc/os-release', platform: os.platform(),
    architecture: os.arch(), kernelRelease: os.release(), uptimeSeconds: Math.floor(os.uptime()) };
  try {
    const text = await readText('/etc/os-release');
    const fields = {};
    for (const line of text.split('\n')) {
      const match = /^(NAME|ID|VERSION|VERSION_ID|PRETTY_NAME)=(.*)$/.exec(line);
      if (!match) continue;
      let value = match[2];
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      fields[match[1]] = safeText(value, 256);
    }
    result.distribution = Object.keys(fields).length ? { available: true, source: '/etc/os-release', ...fields }
      : unavailable('/etc/os-release', 'NO_RECOGNIZED_DISTRIBUTION_FIELDS');
  } catch (error) { result.distribution = unavailable('/etc/os-release', reason(error)); }
  return result;
}

async function cpuTicks() {
  const text = await readText('/proc/stat', 65536);
  const firstLine = text.split('\n', 1)[0];
  if (!/^cpu\s/.test(firstLine)) throw Object.assign(new Error('INVALID_CPU_STAT'), { code: 'INVALID_CPU_STAT' });
  const values = firstLine.trim().split(/\s+/).slice(1, 9).map(Number);
  if (values.length < 4 || values.some(value => !Number.isSafeInteger(value) || value < 0)) {
    throw Object.assign(new Error('INVALID_CPU_STAT'), { code: 'INVALID_CPU_STAT' });
  }
  // user/nice already include guest times; omit the guest fields to avoid double counting.
  return { total: values.reduce((sum, value) => sum + value, 0), idle: values[3] + (values[4] || 0),
    iowait: values[4] || 0 };
}

async function cpuInfo(sampleMs) {
  let cpuModels;
  try { cpuModels = os.cpus(); } catch { cpuModels = []; }
  const load = os.loadavg();
  const result = { available: true, source: 'node:os and /proc/stat', logicalCores: cpuModels.length || null,
    loadAverage: { source: 'node:os.loadavg', oneMinute: load[0], fiveMinutes: load[1],
      fifteenMinutes: load[2] } };
  if (typeof os.availableParallelism === 'function') result.availableParallelism = os.availableParallelism();
  try {
    const started = performance.now(), first = await cpuTicks();
    await new Promise(resolve => setTimeout(resolve, sampleMs));
    const last = await cpuTicks(), total = last.total - first.total, idle = last.idle - first.idle;
    if (total <= 0 || idle < 0 || idle > total) {
      result.utilization = unavailable('/proc/stat', 'CPU_COUNTERS_DID_NOT_ADVANCE_CONSISTENTLY');
    } else {
      result.utilization = { available: true, source: '/proc/stat aggregate tick delta',
        percent: round((total - idle) / total * 100),
        sampleMs: round(performance.now() - started), note: 'Aggregate host CPUs; idle includes iowait.' };
      const iowait = last.iowait - first.iowait;
      result.utilization.iowait = iowait >= 0 && iowait <= total
        ? { available: true, source: '/proc/stat iowait tick delta', percent: round(iowait / total * 100) }
        : unavailable('/proc/stat iowait tick delta', 'IOWAIT_COUNTER_DID_NOT_ADVANCE_CONSISTENTLY');
    }
  } catch (error) { result.utilization = unavailable('/proc/stat', reason(error)); }
  return result;
}

async function memoryInfo() {
  const source = '/proc/meminfo';
  try {
    const values = {};
    for (const line of (await readText(source)).split('\n')) {
      const match = /^(MemTotal|MemFree|MemAvailable|Buffers|Cached|SwapTotal|SwapFree):\s+(\d+)\s+kB$/.exec(line);
      if (match) values[match[1]] = Number(match[2]) * 1024;
    }
    if (!Number.isSafeInteger(values.MemTotal) || values.MemTotal <= 0) return unavailable(source, 'INVALID_MEMORY_TOTAL');
    const result = { available: true, source, totalBytes: values.MemTotal, freeBytes: values.MemFree ?? null,
      availableBytes: values.MemAvailable ?? null, buffersBytes: values.Buffers ?? null,
      cachedBytes: values.Cached ?? null, swapTotalBytes: values.SwapTotal ?? null, swapFreeBytes: values.SwapFree ?? null };
    if (Number.isSafeInteger(values.MemAvailable) && values.MemAvailable >= 0 && values.MemAvailable <= values.MemTotal) {
      result.usedBytes = values.MemTotal - values.MemAvailable;
      result.usedPercent = round(result.usedBytes / values.MemTotal * 100);
      result.usageBasis = 'MemTotal minus MemAvailable';
    } else { result.usage = unavailable(source, 'MEM_AVAILABLE_MISSING_OR_INVALID'); }
    return result;
  } catch (error) { return unavailable(source, reason(error)); }
}

async function diskInfo(root) {
  const source = 'node:fs.statfs(workspace root)';
  if (typeof fs.statfs !== 'function') return unavailable(source, 'STATFS_NOT_SUPPORTED');
  try {
    const workspace = await fs.realpath(root);
    if (!(await fs.stat(workspace)).isDirectory()) return unavailable(source, 'WORKSPACE_NOT_DIRECTORY');
    const info = await fs.statfs(workspace, { bigint: true });
    const total = info.bsize * info.blocks, free = info.bsize * info.bfree, usable = info.bsize * info.bavail;
    if (total <= 0n || free < 0n || usable < 0n || free > total || usable > total) return unavailable(source, 'INVALID_FILESYSTEM_COUNTERS');
    return { available: true, source, workspace, totalBytes: bytesValue(total), freeBytes: bytesValue(free),
      availableBytes: bytesValue(usable), usedBytes: bytesValue(total - free),
      usedPercent: Number(((total - free) * 10000n) / total) / 100,
      note: 'Filesystem containing the workspace; availableBytes excludes blocks reserved from this user.' };
  } catch (error) { return unavailable(source, reason(error)); }
}

async function networkInfo() {
  const source = 'node:os.networkInterfaces and /sys/class/net/*/operstate';
  try {
    const entries = Object.entries(os.networkInterfaces());
    const interfaces = await Promise.all(entries.slice(0, 128).map(async ([name, addresses]) => {
      const entry = { name: safeText(name), addresses: (addresses || []).slice(0, 32).map(address => ({
        family: address.family, address: address.address, internal: address.internal })) };
      if (/^[A-Za-z0-9_.:@-]+$/.test(name)) {
        const file = `/sys/class/net/${name}/operstate`;
        try { entry.operationalState = { available: true, source: file, value: safeText(await readText(file, 256)) }; }
        catch (error) { entry.operationalState = unavailable(file, reason(error)); }
      } else { entry.operationalState = unavailable('/sys/class/net', 'UNSUPPORTED_INTERFACE_NAME'); }
      return entry;
    }));
    return { available: true, source, interfaces, truncated: entries.length > 128,
      note: 'Local interface snapshot; does not establish route, DNS or remote endpoint reachability.' };
  } catch (error) { return unavailable(source, reason(error)); }
}

async function thermalInfo() {
  const source = '/sys/class/thermal/thermal_zone*/{type,temp}';
  try {
    const listed = await namesIn('/sys/class/thermal', /^thermal_zone\d+$/, 64);
    if (!listed.names.length) return unavailable(source, 'NO_THERMAL_ZONE_INTERFACE', { sensors: [] });
    const sensors = await Promise.all(listed.names.map(async name => {
      const directory = `/sys/class/thermal/${name}`;
      let type = null;
      try { type = safeText(await readText(`${directory}/type`, 256)); } catch { /* Temp may still be readable. */ }
      try {
        const text = await readText(`${directory}/temp`, 256), value = Number(text);
        if (!/^-?\d+$/.test(text) || !Number.isSafeInteger(value) || value < -273150 || value > 1000000) {
          return unavailable(`${directory}/temp`, 'INVALID_TEMPERATURE', { name, type });
        }
        return { available: true, source: `${directory}/temp`, name, type, celsius: value / 1000 };
      } catch (error) { return unavailable(`${directory}/temp`, reason(error), { name, type }); }
    }));
    const available = sensors.some(sensor => sensor.available);
    return { available, source, ...(available ? {} : { reason: 'NO_READABLE_THERMAL_SENSOR' }),
      sensors, truncated: listed.truncated };
  } catch (error) { return unavailable(source, reason(error), { sensors: [] }); }
}

async function acceleratorInfo() {
  const source = '/sys/class/devfreq (matching GPU/Mali and NPU/RKNN names)';
  const note = 'Read-only devfreq observation only. Missing interfaces do not prove hardware is absent; no debugfs access or inference workload is used.';
  let listed;
  try { listed = await namesIn('/sys/class/devfreq', /^[A-Za-z0-9_.:@-]+$/); }
  catch (error) {
    return { gpu: unavailable(source, reason(error), { devices: [], note }),
      npu: unavailable(source, reason(error), { devices: [], note }) };
  }
  const groups = await Promise.all(['gpu', 'npu'].map(async kind => {
    const pattern = kind === 'gpu' ? /gpu|mali/i : /npu|rknn/i;
    const names = listed.names.filter(name => pattern.test(name));
    if (!names.length) return unavailable(source, 'NO_MATCHING_DEVFREQ_INTERFACE', { devices: [], note, truncated: listed.truncated });
    const devices = await Promise.all(names.map(async name => {
      const directory = `/sys/class/devfreq/${name}`;
      const [currentFrequencyHz, minimumFrequencyHz, maximumFrequencyHz] = await Promise.all([
        numericFile(`${directory}/cur_freq`), numericFile(`${directory}/min_freq`), numericFile(`${directory}/max_freq`)]);
      return { name, source: directory, currentFrequencyHz, minimumFrequencyHz, maximumFrequencyHz,
        utilization: unavailable(directory, 'NO_SUPPORTED_READ_ONLY_UTILIZATION_INTERFACE') };
    }));
    return { available: true, source, devices, note, truncated: listed.truncated,
      frequencyAvailable: devices.some(device => device.currentFrequencyHz.available) };
  }));
  return { gpu: groups[0], npu: groups[1] };
}

async function accessCheck(file, mode) {
  try { await fs.access(file, mode); return { available: true, source: 'node:fs.access', allowed: true }; }
  catch (error) {
    const code = reason(error);
    if (code === 'EACCES' || code === 'EPERM') return { available: true, source: 'node:fs.access', allowed: false, reason: code };
    return unavailable('node:fs.access', code);
  }
}

async function cameraInfo() {
  const source = '/dev/video* metadata and node:fs.access';
  const note = 'Nodes and current process access only; no capture device is opened, queried or tested.';
  try {
    const listed = await namesIn('/dev', /^video\d+$/);
    if (!listed.names.length) return unavailable(source, 'NO_VIDEO_NODES', { devices: [], note });
    const devices = await Promise.all(listed.names.map(async name => {
      const node = `/dev/${name}`;
      try {
        if (!(await fs.lstat(node)).isCharacterDevice()) return unavailable(node, 'NOT_CHARACTER_DEVICE', { node });
        const [readAccess, writeAccess] = await Promise.all([accessCheck(node, constants.R_OK), accessCheck(node, constants.W_OK)]);
        return { available: true, source: 'node:fs.lstat and node:fs.access', node, readAccess, writeAccess };
      } catch (error) { return unavailable(node, reason(error), { node }); }
    }));
    const available = devices.some(device => device.available);
    return { available, source, ...(available ? {} : { reason: 'NO_ACCESSIBLE_VIDEO_METADATA' }), devices,
      truncated: listed.truncated, note };
  } catch (error) { return unavailable(source, reason(error), { devices: [], note }); }
}

async function deviceStatus(root, opts = {}) {
  const sampleMs = opts.cpuSampleMs ?? 100;
  if (!Number.isInteger(sampleMs) || sampleMs < 50 || sampleMs > 1000) throw new Error('INVALID_CPU_SAMPLE_MS: integer from 50 to 1000 required');
  const startedAt = new Date().toISOString();
  const [platform, cpu, memory, disk, network, thermal, accelerators, cameras] = await Promise.all([
    platformInfo(), cpuInfo(sampleMs), memoryInfo(), diskInfo(root), networkInfo(), thermalInfo(), acceleratorInfo(), cameraInfo()]);
  return { sampledAt: new Date().toISOString(), startedAt, scope: 'host', platform, cpu, memory, disk, network,
    thermal, gpu: accelerators.gpu, npu: accelerators.npu, cameras,
    note: 'Snapshot of the bridge process host, not a container resource guarantee or a full hardware health test.' };
}

function isWithin(root, target) {
  const relative = path.relative(root, target);
  return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}

async function toolPresence(name, workspace) {
  let rejectedWorkspacePath = false, permissionDenied = false;
  for (const directory of SYSTEM_PATHS) {
    const candidate = path.join(directory, name);
    try {
      const resolved = await fs.realpath(candidate);
      if (workspace && isWithin(workspace, resolved)) { rejectedWorkspacePath = true; continue; }
      if (!(await fs.stat(resolved)).isFile()) continue;
      await fs.access(resolved, constants.X_OK);
      return { available: true, source: 'fixed system path metadata/access', path: candidate, resolvedPath: resolved,
        probeMethod: 'Executable permission only; binary was not executed.' };
    } catch (error) { if (error.code === 'EACCES' || error.code === 'EPERM') permissionDenied = true; }
  }
  return unavailable('fixed system path metadata/access', rejectedWorkspacePath ? 'WORKSPACE_EXECUTABLE_EXCLUDED'
    : permissionDenied ? 'EXECUTABLE_ACCESS_DENIED' : 'NOT_FOUND_IN_SYSTEM_PATHS');
}

async function workspaceInfo(root) {
  const source = 'node:fs.realpath/stat/access';
  try {
    const workspace = await fs.realpath(root);
    if (!(await fs.stat(workspace)).isDirectory()) return unavailable(source, 'WORKSPACE_NOT_DIRECTORY');
    const [readAccess, writeAccess, traverseAccess] = await Promise.all([
      accessCheck(workspace, constants.R_OK), accessCheck(workspace, constants.W_OK), accessCheck(workspace, constants.X_OK)]);
    return { available: true, source, path: workspace, readAccess, writeAccess, traverseAccess,
      note: 'Process filesystem permissions only; tool policy and sandbox rules can impose narrower access.' };
  } catch (error) { return unavailable(source, reason(error)); }
}

async function environmentCheck(root) {
  const [platform, workspace] = await Promise.all([platformInfo(), workspaceInfo(root)]);
  const entries = await Promise.all(TOOL_NAMES.map(async name => [name, await toolPresence(name, workspace.path)]));
  return { sampledAt: new Date().toISOString(), scope: 'host', platform, workspace,
    runtime: { available: true, source: 'current node process', nodeVersion: process.versions.node,
      architecture: process.arch, platform: process.platform },
    tools: Object.fromEntries(entries), searchedSystemPaths: [...SYSTEM_PATHS],
    note: 'No subprocess or workspace binary was executed. Presence does not establish version, SDK compatibility, credentials or hardware functionality; environment variables are not enumerated.' };
}

async function processPressure() {
  const source = '/proc/stat';
  try {
    const fields = new Map();
    for (const line of (await readText(source, 65536)).split('\n')) {
      const match = /^(procs_running|procs_blocked) (\d+)$/.exec(line);
      if (match && Number.isSafeInteger(Number(match[2]))) fields.set(match[1], Number(match[2]));
    }
    if (fields.size !== 2) return unavailable(source, 'PROCESS_COUNTERS_UNAVAILABLE');
    return { available: true, source, runnable: fields.get('procs_running'), blocked: fields.get('procs_blocked') };
  } catch (error) { return unavailable(source, reason(error)); }
}

function networkSummary() {
  const source = 'node:os.networkInterfaces';
  try {
    const interfaces = Object.values(os.networkInterfaces());
    const nonLoopback = family => interfaces.filter(addresses => addresses.some(addr => !addr.internal && addr.family === family)).length;
    return { available: true, source, interfaceCount: interfaces.length,
      withNonLoopbackIPv4: nonLoopback('IPv4'), withNonLoopbackIPv6: nonLoopback('IPv6') };
  } catch (error) { return unavailable(source, reason(error)); }
}

async function inspectLinux(root, sampleMs) {
  const startedAt = new Date().toISOString();
  const [platform, cpu, memory, storage, processes, entries] = await Promise.all([
    platformInfo(), cpuInfo(sampleMs), memoryInfo(), diskInfo(root), processPressure(),
    Promise.all(TOOL_NAMES.map(async name => {
      const { available, source, reason } = await toolPresence(name, root);
      return [name, { available, source, ...(reason ? { reason } : {}) }];
    }))
  ]);
  // The device collectors also serve local callers. Project only host-safe
  // data here. In particular skip /dev, sysfs hardware and interface addresses.
  const { workspace: _workspace, ...disk } = storage;
  return { scope: 'host', startedAt, sampledAt: new Date().toISOString(), platform, cpu, memory,
    storage: disk, processes, network: networkSummary(), nodeVersion: process.versions.node,
    toolPresence: Object.fromEntries(entries) };
}

module.exports = { deviceStatus, environmentCheck, inspectLinux };
