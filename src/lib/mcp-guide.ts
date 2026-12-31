// Shared by the server and the public guide so tool names stay in sync.
export const MCP_TOOLS = {
  check_connection: { title: '检查连接', summary: '验证 MCP 连接和密钥，按北京时间返回今天的日期。不访问数据库。', readOnly: true },
  list_transactions: { title: '查询账单', summary: '按月份或起止日期查询收支，可叠加分类、类型和关键词。最新在前，支持翻页。', readOnly: true },
  get_monthly_summary: { title: '月度汇总', summary: '查看当月支出总额、分类、每日支出和上月支出，交易笔数包含收入。', readOnly: true },
  add_transaction: { title: '记一笔', summary: '新增收入或支出，可记录品牌、商品、分类和备注。', readOnly: false },
  edit_transaction: { title: '修改账单', summary: '先查询账单，再带上记录版本修改指定字段。', readOnly: false },
  delete_transaction: { title: '删除账单', summary: '先查询并确认目标，再带上记录版本删除。', readOnly: false },
  get_dashboard: { title: '读取健康档案', summary: '查看出生日期、全部体重和实际接种记录，包含已停用计划的历史记录。', readOnly: true },
  list_weight_records: { title: '查询体重', summary: '按测量日期查询体重和记录版本，最新在前，支持翻页。只查最新一次用 limit=1。', readOnly: true },
  get_vaccine_schedule: { title: '查询疫苗计划', summary: '按名称、别名、登记状态或建议接种日期筛选。返回计划 ID、剂次、实际日期和记录版本。', readOnly: true },
  get_care_schedule: { title: '查询儿保安排', summary: '按日期范围查看儿保时间与项目，省略日期可看全部安排。', readOnly: true },
  save_weight: { title: '记录体重', summary: '按测量日期保存公斤数，更新前核对记录版本。', readOnly: false },
  save_vaccination: { title: '登记接种', summary: '按疫苗计划 ID 保存实际接种日期。', readOnly: false },
} as const;

export const MCP_EXAMPLES = [
  '只检查 MCP 连接，告诉我北京时间今天是几号，不读取家庭记录。',
  '帮我汇总 2026 年 10 月的支出，看看主要花在哪些分类。',
  '列出最近 7 天买奶粉的支出，包含今天，查完所有分页。',
  '记一笔：今天买奶瓶花了 29.9 元，分类是喂养用品。',
  '查鱼蛋最近两次体重，告诉我两次相隔几天、差多少克。',
  '列出未来 30 天的儿保安排和还没登记的疫苗计划。',
  '先列出乙肝疫苗的计划和已接种情况，等我确认剂次后再登记。',
];
