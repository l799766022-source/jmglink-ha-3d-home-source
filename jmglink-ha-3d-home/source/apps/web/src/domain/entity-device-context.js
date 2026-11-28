export function indexDevicesByEntityId(devices) {
  const byEntityId = new Map();

  for (const device of devices) {
    for (const entityId of device.selectedEntityIds ?? []) {
      byEntityId.set(entityId, device);
    }
  }

  for (const device of devices) {
    if (!device.entityOnly) continue;
    for (const entityId of device.extraEntityIds ?? []) {
      if (!byEntityId.has(entityId)) byEntityId.set(entityId, device);
    }
  }

  return byEntityId;
}
