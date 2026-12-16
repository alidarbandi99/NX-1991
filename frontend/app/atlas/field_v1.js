export function fieldKey(record) {
  return record?.field ? (record.field.field_id||JSON.stringify([record.field.name,record.field.box,record.field.polygon??null])) : null;
}
