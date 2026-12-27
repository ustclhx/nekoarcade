// 各款页面共用的「不许这么写」：模型下定论的说法、把 AI 试玩写成人工实测
// 作者没有明说「用它做的」（只打了标签、只提了一句）时，标题、描述、导语、正文、卡片都不许命中。模型页收的两家（Astra、Claude）都管
const MODEL = '(?:(?:GPT-6(?:\\.3)? )?Astra|Claude(?: Opus 5\\.6| Code)?)';
export const MADE_WITH = new RegExp([
  `${MODEL}\\s*製`, `${MODEL}で(?:作|制作|開発)`,
  `(?:made|built|created|developed|powered) (?:with|by|using|in) (?:OpenAI's |Anthropic's )?${MODEL}`,
  `(?:用|由)\\s*${MODEL}\\s*(?:做|制作|开发|生成)`, `${MODEL}\\s*(?:做的|制作的)`,
].join('|'), 'i');
export const HUMAN = /hand-tested|human (editor|tester)s? (played|tested)|we \(humans\)|人工实测|真人(试玩|实测)|人が実際に|人間が(遊|プレイ)/i;
