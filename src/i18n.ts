export type Lang = 'en' | 'zh';
const en = {
  app: 'Industrial Diagram Studio', concept: 'Concept drawing with fictional components. Not a wiring specification.',
  undo: 'Undo', redo: 'Redo', fit: 'Fit', zoomIn: 'Zoom in', zoomOut: 'Zoom out', pan: 'Pan', open: 'Open', save: 'Save JSON', sample: 'Reset sample', svg: 'SVG', png: 'PNG', viewOnly: 'View only',
  components: 'Components', place: 'Place selected', pickFirst: 'Select a component above, or drag it onto the canvas.', titleField: 'Drawing title',
  sensors: 'Sensors', modules: 'Modules', actuators: 'Actuators', supply: 'Supply', interfaces: 'Interfaces',
  find: 'Find by ID or label', noMatch: 'No component matches.', properties: 'Properties', nothing: 'Select a component or wire to see its details.',
  id: 'ID', label: 'Label', type: 'Type', metadata: 'Sample metadata', connections: 'Connections', none: 'No connections yet.', idTaken: 'That ID is already used.', idEmpty: 'Enter an ID.',
  connect: 'Connect', fromPort: 'From port', toPort: 'To port', remove: 'Delete', wire: 'Wire', category: 'Category', from: 'From', to: 'To', open_end: 'Not connected',
  checks: 'Checks', clean: 'No problems found.', checkNote: 'Checks drawing consistency only, not electrical correctness.', error: 'Error', warning: 'Warning', wires: 'Wire categories',
  power: 'Power 24 V', ref: 'Sensor supply 5 V', ground: 'Ground', signal: 'Sensor signal', drive: 'Actuator drive', data: 'Data network',
  rejected: 'Wire not added.', kept: 'Connection refused.', loaded: 'Drawing opened.', loadFail: 'Could not open the file.', saved: 'JSON saved.', exportFail: 'Export failed.', close: 'Dismiss', overview: 'Show overview',
  'open-end': 'Wire {w} has an end that is not on a port.', 'open-end-new': 'Both ends must land on a port.', 'same-component': '{a} and {b} are on the same component.',
  category_rule: '{a} is {ca} but {b} is {cb}.', direction: '{a} and {b} point the same way. Join an output to an input.', occupied: '{p} already has a wire.', duplicate: '{a} and {b} are already joined.',
  'open-port': '{n} has open ports: {p}.', isolated: '{n} is not connected to anything.', 'duplicate-id': 'ID {n} is used more than once.', 'no-label': '{n} has no label.',
};
export type Key = keyof typeof en;
/** Draft translation for evaluation; have a native technical reviewer check it before customer use. */
const zh: Record<Key, string> = {
  app: '工业图表工作室', concept: '概念图，使用虚构元件，不是接线规范。',
  undo: '撤销', redo: '重做', fit: '适应窗口', zoomIn: '放大', zoomOut: '缩小', pan: '平移', open: '打开', save: '保存 JSON', sample: '重置示例', svg: 'SVG', png: 'PNG', viewOnly: '只读',
  components: '元件库', place: '放置所选元件', pickFirst: '在上方选择元件，或将其拖到画布上。', titleField: '图纸标题',
  sensors: '传感器', modules: '模块', actuators: '执行器', supply: '电源', interfaces: '接口',
  find: '按编号或名称查找', noMatch: '没有匹配的元件。', properties: '属性', nothing: '选择元件或导线以查看详情。',
  id: '编号', label: '名称', type: '类型', metadata: '示例元数据', connections: '连接', none: '尚无连接。', idTaken: '该编号已被使用。', idEmpty: '请输入编号。',
  connect: '连接', fromPort: '起始端口', toPort: '目标端口', remove: '删除', wire: '导线', category: '类别', from: '起点', to: '终点', open_end: '未连接',
  checks: '检查', clean: '未发现问题。', checkNote: '仅检查图纸一致性，不验证电气正确性。', error: '错误', warning: '警告', wires: '导线类别',
  power: '电源 24 V', ref: '传感器电源 5 V', ground: '接地', signal: '传感器信号', drive: '执行器驱动', data: '数据网络',
  rejected: '未添加导线。', kept: '连接被拒绝。', loaded: '图纸已打开。', loadFail: '无法打开文件。', saved: 'JSON 已保存。', exportFail: '导出失败。', close: '关闭', overview: '显示概览',
  'open-end': '导线 {w} 有一端未连接到端口。', 'open-end-new': '两端都必须连接到端口。', 'same-component': '{a} 和 {b} 位于同一元件上。',
  category_rule: '{a} 是{ca}，而 {b} 是{cb}。', direction: '{a} 和 {b} 方向相同，请将输出连接到输入。', occupied: '{p} 已有导线。', duplicate: '{a} 和 {b} 已经连接。',
  'open-port': '{n} 有未连接的端口：{p}。', isolated: '{n} 未连接任何元件。', 'duplicate-id': '编号 {n} 重复。', 'no-label': '{n} 没有名称。',
};
const zhNames: Record<string, string> = {
  'sensor.temperature': '温度传感器', 'sensor.pressure': '压力传感器', 'sensor.speed': '转速传感器', 'sensor.position': '位置传感器', 'module.controller': '控制模块', 'module.gateway': '网络网关',
  'actuator.valve': '电磁阀', 'actuator.relay': '继电器', 'actuator.motor': '电机', 'actuator.lamp': '指示灯', 'supply.battery': '蓄电池', 'supply.fuse': '熔断器', 'supply.splice': '接线点', 'supply.ground': '接地点', 'interface.diagnostic': '诊断接口',
};
export const translator = (lang: Lang) => (k: Key, args: Record<string, string> = {}) =>
  (lang === 'zh' ? zh : en)[k].replace(/\{(\w+)\}/g, (_, a: string) => args[a] ?? '');
export type T = ReturnType<typeof translator>;
export const symbolName = (lang: Lang, s: { type: string; name: string }) => (lang === 'zh' ? zhNames[s.type] : undefined) ?? s.name;
