/** 示范案例库（参考 6SQ 示范案例思路，预置完整 D1-D8 范例） */
const DEMOS = [
  {
    id: 'DEMO-001', title: '外壳划伤客诉（经典范例）', category: '外观划伤 / 磕碰',
    input: {
      company: 'XX 精密制造有限公司', department: '质量部', customer: 'XX 客户 IQC',
      date: '2026-12-01', severity: '严重',
      problem: '客户反馈：ABS 外壳表面出现多条划伤，长度约 20mm，位于装配线转运后，客户 IQC 开箱检查时发现 3 台不良。',
      product: 'ABS 外壳 / 装配一线', model: 'X100-A', batch: 'LOT-20261128-02', quantity: '3 台 / 抽检 50 台',
      leader: '张工', dueDate: '2026-12-15', team: '李生产, 王工艺, 陈检验, 刘设备',
      causes: '设备定位块磨损产生毛刺\n外观检验缺少限度样品且抽检比例不足',
      verification: '改善后连续生产 3 批共 1500 件，划伤不良由 2.1% 降至 0，Cpk=1.67',
      signMaker: '张工', signChecker: '质量经理', signApprover: '总经理'
    },
    note: '完整演示发生面/流出面区分、5Why 与对策闭环，适合新人学习。'
  },
  {
    id: 'DEMO-002', title: '尺寸超差批量不良', category: '尺寸超差 / 变形',
    input: {
      company: 'XX 精密制造有限公司', department: '质量部', customer: 'XX 汽车部件',
      date: '2026-11-20', severity: '严重',
      problem: '客户反馈轴承座孔径连续 5 件超出上偏差 0.03mm，导致装配干涉，停产待处理。',
      product: '轴承座 / CNC 加工线', model: 'BRG-200', batch: 'LOT-20261118-01', quantity: '5 件 / 批量 200 件',
      leader: '李工', dueDate: '2026-12-05', team: '王编程, 陈操作, 赵检验',
      causes: '刀具磨损未做寿命管理\n首件确认后未做巡检',
      verification: '更换刀具并设定寿命管理后，连续 2 批尺寸 Cpk 从 0.98 提升至 1.72'
    },
    note: '演示 SPC/Cpk 验证与刀具寿命管理类对策。'
  },
  {
    id: 'DEMO-003', title: '标签错贴流出', category: '标识 / 标签错误',
    input: {
      company: 'XX 精密制造有限公司', department: '质量部', customer: 'XX 电商客户',
      date: '2026-11-10', severity: '一般',
      problem: '客户反馈收到的产品标签型号与实物不符，条码扫描信息错误，涉及 2 个订单。',
      product: '成品包装 / 包装线', model: 'X200-B', quantity: '2 单 / 40 台',
      leader: '陈工', dueDate: '2026-11-25', team: '刘包装, 王打单',
      causes: '标签模板版本未受控\n打印未与工单联动',
      verification: '标签打印与工单联动后，连续 500 台扫码核对无错'
    },
    note: '演示防错（Poka-Yoke）与标识可追溯类对策。'
  }
];
if (typeof module !== 'undefined' && module.exports) module.exports = DEMOS;
