# Thordata Make 集成调研与建议方案

调研日期：2026-11-20。状态：供评审的方案，尚未实施或发布。

## 1. 建议结论

在本目录开发一个 **Thordata Make Custom App**，覆盖 SERP 和 Web Scraper 两个产品。交付物是 Make 应用源码、安装说明、示例 Scenario Blueprint 和测试材料。用户通过邀请链接安装，后续申请 Make 官方目录审核。

建议首版为 **1 种 API Key Connection + 5 个模块**：执行搜索、创建抓取任务、查询抓取状态、获取抓取结果、通用 API 调用。搜索引擎和抓取产品作为模块内选项，不为每一个引擎或网站创建独立模块。

首版能力基线是仓库已有的 **34 个 SERP 引擎、7 个 Web Scraper 动作**。先用少量代表性接口完成 Make 平台验证，再扩展到全部基线；不把“读取到新产品”自动等同于“已支持新产品”。

开发优先采用 Make 原生 JSON/IML 通信配置；利用构建期脚本把现有 Schema 转成表单、选项及参数映射。自定义 IML JavaScript 函数作为可选增强，不能假定账号默认有权限。无需默认引入独立中转服务，也不直接打包现有 JavaScript SDK 到 Make 运行时。

## 2. 证据范围与局限

- 已检查 `acen-sdk-package` 的目录、Git 状态及最近提交；调研开始时工作区干净，`make`、`zapier` 目录为空。
- 重点阅读 n8n 的实际请求、Schema、任务执行、结果解析代码；交叉参考 Dify、JavaScript SDK、LangChain、LlamaIndex、MCP 的文档或实现。
- 为核实认证差异、状态语义和 Schema 入口，只读检查了相邻后端项目的相关控制器与路由。
- 已核对 Make 官方开发、发布、认证、动态字段、自定义函数和异步请求文档。本文的平台规则均附官方来源。
- 本次从当前环境访问公开 SERP Schema 和 Web Scraper SDK operations 接口均收到 HTTP 403。因此，34 个引擎来自本地 Schema 快照，7 个动作来自现有集成白名单；不声称这是线上实时完整目录，也不将 403 直接归因于接口未部署。
- 没有使用账户凭据，没有执行收费搜索或提交抓取任务，没有登录 Make 做平台运行验证。

## 3. 现有代码值得借鉴的部分

| 来源 | 可复用的知识与规则 | 迁移时的区别 |
| --- | --- | --- |
| n8n | Schema 驱动表单、参数序列化、来源标记、错误分类、下载地址校验 | 其 Node.js 代码和 30–900 秒等待配置不能直接迁入 Make |
| Dify | 34 个引擎工具、7 个固定抓取工具、Schema 快照、明确的输入字段 | 不照搬 41 个工具的展现方式；其保存凭据会调用真实搜索 |
| JavaScript SDK | 提交、轮询、下载协议及任务 ID 保留规则 | Make 自定义函数不是完整 Node.js 环境，不能直接 require SDK |
| LangChain / LlamaIndex | 同一调用入口组合搜索和抓取，completed/partial/empty 等结果语义 | 面向 Agent 的 Tool 包装不作为 Make 的应用结构 |
| MCP 与后端 | 只读统计认证、账户 API Key 与 SERP Token 的真实区别 | MCP 接口名称不代表其凭据对所有抓取接口通用 |

核心代码依据：

- [n8n 服务地址](n8n/n8n-nodes-thordata/endpoints.ts)
- [SERP Schema 客户端](n8n/n8n-nodes-thordata/nodes/Thordata/schema-client.ts)
- [SERP 请求构造](n8n/n8n-nodes-thordata/nodes/Thordata/request.ts)
- [Web Scraper 生命周期](n8n/n8n-nodes-thordata/nodes/Thordata/web-scraper-execute.ts)
- [Web Scraper 结果与错误](n8n/n8n-nodes-thordata/nodes/Thordata/web-scraper-result.ts)
- [Dify 能力说明](dify/thordata-serp-plugin/README.md)
- [JavaScript 抓取实现](sdk/thordata-javascript/src/web_scraper.js)
- [MCP 凭据判定](api/acen-web-homepage-api/controller/mcpAuth.go)
- [开放 API 认证](api/acen-web-homepage-api/middleware/auth/auth.go)

## 4. 三种交付路线

| 路线 | 优点 | 代价 | 建议 |
| --- | --- | --- | --- |
| 原生 Custom App + 示例 Blueprint | 连接复用、标准表单、可映射输出、邀请安装、可申请审核 | 需要 Make 平台联调与维护配置 | **采用** |
| 仅 HTTP 模块 Blueprint | 快速验证协议、无需开发完整应用 | 用户需配置认证与请求，缺少统一产品体验 | 仅作为验证或应急示例 |
| Make App + 自建中转服务 | 可在服务端统一认证、Schema、结果格式和回调 | 增加部署、凭据处理、运维和故障点 | 暂不采用；原生能力验证失败后再评估 |

Make 支持本地开发及部署整个应用；应用目录包含组件配置文件，入口为 `makecomapp.json`。Blueprint 是场景模板，不能替代应用安装，也不包含真实连接凭据。[本地开发](https://developers.make.com/custom-apps-documentation/get-started/choose-how-to-build-your-custom-app/apps-sdk/local-development-for-apps/develop-app-in-a-local-workspace-offline.md)、[部署](https://developers.make.com/custom-apps-documentation/get-started/make-apps-editor/apps-sdk/local-development-for-apps/deploy-changes-from-local-app-to-make-app)

## 5. 首版模块与输出

| 显示名称（建议） | 类型 | 用户输入 | 输出与行为 |
| --- | --- | --- | --- |
| Run a SERP Query | Action | 引擎、对应表单、可选高级参数 | 一个查询响应 bundle：engine、query（允许为空）、task_id（如有）、result |
| Create a Scraping Task | Action | Scraper 下拉框、对应字段、include_errors | 提交一次后立即返回 task_id、spider_id、submitted；不等待全部完成 |
| Get a Scraping Task | Action | task_id | task_id、原始状态 Running / Ready / Failed；Running 是正常状态 |
| Get Scraping Results | Action | task_id | 检查就绪后取回数据，输出 task_id、records[]、record_count；未就绪返回明确错误，不重新提交 |
| Make an API Call | Universal | 服务域选择、相对路径、方法、参数 | body、headers、statusCode；自动使用 Connection |

“Run a SERP Query”采用 Action 是因为一次调用返回完整搜索响应，包含自然结果及其他区域；不把 API 名称中的 Search 自动等同于 Make 的 Search 模块。用户需要逐条处理时使用 Iterator。首版不自动翻页，避免一次执行产生不可见的额外查询费用。

表格描述的是目标输出契约。SERP 的常见结果字段需要用各引擎的脱敏样本建立 Interface；其余数据保留在完整 result 中。不要只声明一个无子字段的 collection 就认为用户可以方便映射全部字段。抓取结果也应为七类产品提供可映射的主要字段和完整 records。

如果完成 partial / empty 等语义判定需要自定义函数，则应先验证函数权限；未完成语义判定时只能返回原始任务状态与记录，不能伪称 completed。后续可添加短任务“一步抓取”或文件下载模块，但首版不依赖它们。

Make 要求使用 API 的应用提供一个 Universal 模块，而且该模块必须使用相对路径。两个 Thordata 域名通过固定枚举选择；拒绝绝对 URL、协议相对路径及认证字段覆盖，避免把连接凭据发送到任意地址。[Universal 模块](https://developers.make.com/custom-apps-documentation/app-components/modules/universal-module)

## 6. SERP 能力与 Schema 策略

现有快照包含 Google 及其子引擎、Bing 及其子引擎、Yandex、DuckDuckGo，共 34 个引擎。Google Flights、Lens、Scholar Author 等不一定以 q 为唯一或必填输入，应按引擎 Schema 生成字段，不能套一个通用“关键词必填”表单。

建议采用构建期 Schema 快照生成：

1. 固定受支持引擎列表，从已校验 Schema 生成嵌套表单与参数序列化配置。
2. 遵循 `audience=is_serp_old=0`，只显示 visible 字段，仅应用可见默认值。
3. 类型映射覆盖 string → text、number、boolean、select、多选和 JSON；不要把 Thordata 的类型名原样传给 Make。
4. cr/lr 多选沿用现有 `|` 拼接规则，其他数组按上游协议序列化；联动 Location/UULE 不能无声丢失。
5. extra parameters 只作为高级补充，保留 engine、结构化输出标记、认证和来源字段的控制权。
6. Schema 更新经过生成、差异检查及契约测试后发布；不在用户每次执行时依赖公开 Schema 接口。

Make 的动态字段 RPC 可以在选择引擎后生成字段，但复杂类型、嵌套选项和规则转换可能需要自定义 IML。首版以生成后的静态嵌套字段为默认，远程 RPC 优先用于简单的动态选项；若验证表明纯原生 RPC 可以完整覆盖，再替换对应部分。[动态字段 RPC](https://developers.make.com/custom-apps-documentation/app-components/rpcs/dynamic-fields-rpc)

自定义 IML 函数官方明确为默认不开通，需要联系 helpdesk；运行环境只有 JavaScript 内建对象与 Buffer，执行限制为 10 秒、代码字符上限 5000。不得将完整 SDK、网络轮询或大型 Schema 快照塞进函数。[自定义 IML 函数](https://developers.make.com/custom-apps-documentation/app-components/iml-functions)

## 7. Web Scraper 范围

第一版保持现有集成已经收敛的七个动作：

| 产品选项 | 固定 spider_id | 输入 |
| --- | --- | --- |
| LinkedIn 公司信息 | linkedin_company_information_by-url | url |
| LinkedIn 职位信息 | linkedin_job_listings_information_by-job-url | job_url |
| YouTube 关键词视频 | youtube_video-post_by-keyword | keyword；可选 num_of_posts |
| YouTube Explore | youtube_video-post_by-explore | url；可选 all_tabs |
| Facebook 个人资料 | facebook_profile_by-profiles-url | url |
| Twitter/X 个人资料 | twitter_profile_by-profileurl | url |
| Amazon 分类商品 | amazon_product_by-category-url | url、page_turning；可选 sort_by |

注意：`all_tabs` 的 False 在当前上游 Schema 中有 `flase` 的拼写；界面展示正常布尔语义，传输值必须按已验证协议处理。num_of_posts 不能直接采用 Schema 中被标记无效的字符串默认值。Amazon 的默认排序沿用 Best Sellers。

后端另有 `/web-scraper/sdk/operations`，返回 `resource=web_scraper_sdk`，与 `/web-scraper/schema/operations` 的 `resource=web_scraper` 不同。建议将 SDK operations 作为未来构建期支持目录的候选；先验证线上可用性及差异，不直接套现有解析器，更不自动开放全部产品。

Make 的审核规则禁止 scraper 应用及模块名称包含第三方服务名。因此应用名用 Thordata，模块用通用动作名。第三方服务名放在产品选项中是本方案的设计建议，仍需审核确认；不是官方明确承诺允许的例外。[审核前提](https://developers.make.com/custom-apps-documentation/app-review/prerequisites)

## 8. 接口协议与来源标记

| 用途 | 请求 | 鉴权/关键数据 |
| --- | --- | --- |
| SERP Schema | GET `https://api.thordata.com/serp/playground/schema?lang=en` | 公开 Schema，code=0 |
| Scraper 支持目录 | GET `https://api.thordata.com/web-scraper/sdk/operations` | 公开配置，需确认线上部署 |
| Scraper 参数 | GET `https://api.thordata.com/web-scraper/schema/parameters?spider_id=...` | 公开 Schema，code=0 |
| 搜索 | POST `https://scraperapi.thordata.com/request` | Bearer；urlencoded；结构化输出沿用 isjson=1、json=1 |
| 创建任务 | POST `https://scraperapi.thordata.com/builder` | Bearer；urlencoded；spider_parameters 是包含单个输入对象的 JSON 数组字符串 |
| 查询状态 | POST `https://api.thordata.com/api/web-scraper-api/tasks-status` | sign 请求头；表单字段 tasks_ids |
| 获取下载地址 | POST `https://api.thordata.com/api/web-scraper-api/tasks-download` | sign 请求头；表单字段 tasks_id、type=json |
| 下载结果 | GET 服务返回的 `https://scraperapi.thordata.com/download?...` | URL 可能带 api_key；不能输出或记录原始完整地址 |

SERP 按 n8n 的现有约定使用 `platform=make`、`Origin=make`、`api-source=sdk` 请求头。Web Scraper 的 POST 使用顶层表单字段 `api_source=sdk`、`source_platform=make`，不能误放到 spider_parameters 或请求头中。`make` 的统计归因应在实际联调时确认。

Base 只共享确定通用的配置。各请求明确区分 Bearer、sign 和下载 URL 凭据；公开 Schema 请求不需要附加用户凭据。Schema 的 code=0 与任务 API 的 code=200 必须分别判断，HTTP 200 不一定意味着业务成功。

## 9. Connection 方案与认证差异

推荐一个 `Thordata API Key` Connection 类型，只有一个密码字段 apiKey。一个用户可以保存多个 Connection 实例，不要求同时填写两把密钥。面向同时使用两套餐的用户，优先引导使用账户公开 API Key，并验证其对两类接口的实际权限。

当前代码存在不能忽略的差异：

- n8n 文档区分 SERP 凭据与 Dataset/Web Scraper 凭据。
- Dify、LangChain、LlamaIndex 文档倾向描述“一把 Key”。
- 后端 `resolveMCPCredential` 同时识别 SERP Token 与账户公开 API Key。
- 任务查询/下载的 `ApiSignMiddleware` 则通过 sign 检查公开 API Key，并没有直接复用上述双来源判定。

所以“单个 Connection 输入字段”可行，但“任何 SERP Token 都能完成抓取全链路”没有足够证据。创建任务成功也不等于同一凭据可以查状态或下载。这是实现前必须用真实账号验证的契约问题。

连接验证优先选不收费的只读 API。已有候选为 `GET /mcp/serp/statistics`，Bearer 认证，自动附带当天 start_date、end_date 和明确 timezone；本地代码表明它只读统计、接受两类凭据，不要求剩余搜索配额。仍需验证线上可用性，并明确它只验证凭据身份，不证明抓取权限。

若该端点不适合作为长期连接校验，建议后端补一个最小的身份/能力查询接口；这是备选后端改动，不是已存在接口。不建议使用真实 SERP 查询验证，避免保存连接即消耗查询；也不推荐账户 info 接口，因为它的响应包含与本集成无关的代理账户密码等数据。

Make 要求连接能够识别错误凭据，公开 Schema 的成功响应不能用来验证 Key。[连接规范](https://developers.make.com/custom-apps-documentation/best-practices/connections)

## 10. 异步流程、重试与恢复

短流程示例：创建任务 → Sleep → 查询状态 → Ready 过滤器 → 获取结果 → Iterator → 目标系统。一次 Sleep 后仍是 Running 时，必须有后续恢复流程，不能把过滤器结束当作任务已处理。

正式示例建议提供两个 Scenario：

1. 提交场景：创建任务后把 task_id、spider_id、创建时间、业务关联 ID 写入 Make Data Store。
2. 定时收取场景：读取待处理任务 → 查询状态；Running 保留，Ready 下载并交付后标记完成，Failed 记录原因。过期任务进入人工检查；以 task_id + 记录标识实现下游幂等。

现有任务状态控制器对未查到结果的任务也可能返回 Running，不能无限期等待。应设置业务截止时间，超时后检查任务列表/控制台，而不是重新创建任务。

Make 文档说明请求默认超时为 40 秒，配置上限为 300 秒。SERP 可按实际延迟验证适当增加超时；长抓取以跨场景恢复为主，不把 300 秒当作所有任务一定能完成的保证。[超时配置](https://developers.make.com/custom-apps-documentation/app-components/base)

Make 支持多请求与 repeat，但 repeat 的 delay、limit 必须为固定值，condition 应读取 temp；若后续添加有限等待模块，只对状态查询 repeat，绝不重复 builder。需要在真实 Make 环境验证多请求累计耗时与超时行为。[请求与 repeat](https://developers.make.com/custom-apps-documentation/component-blocks/api/making-requests)

错误处理约定：

- 认证失败、无权限、余额不足、参数不合法分别给出可理解的错误。
- 429/临时网络故障在只读状态查询与结果下载阶段允许有界重试。
- 创建任务超时、连接中断或结果不明：提示“提交结果未知”，保存已知 task_id；不自动重提。SERP 自动重试也可能产生额外计费，需独立设计。
- 模板中的 Retry/Incomplete execution 从失败的读取步骤恢复，不能无条件重跑创建任务。
- 下载地址校验固定 HTTPS 域名、路径及 task_id；不把原始带密钥 URL 作为模块输出。日志同时处理 Authorization、sign、query.api_key 和响应中的 download 字段。
- 大结果先验证平台与套餐文件/数据大小限制；首版不承诺无限量 JSON 展开。超限时明确失败或使用后续文件模式，不能静默截断。

## 11. 建议目录和维护方式

目标目录为 `make/`。下列为逻辑分工，实际 Make 组件目录及 metadata 文件由官方扩展创建/克隆后确定，不凭空发明可导入格式。

| 目录/文件 | 用途 |
| --- | --- |
| RESEARCH.md | 本次调研 |
| README.md | 产品说明、安装、凭据来源、费用与异步使用说明 |
| app/makecomapp.json | 官方本地应用入口与部署映射 |
| app 下的 base / connections / modules / rpcs 组件 | Make 原生配置、表单、通信、Interface、样例 |
| schemas/ | 经审核的 Schema 快照及版本信息 |
| scripts/ | 构建期生成与一致性检查；不进入 Make 运行时 |
| tests/fixtures/ | 脱敏请求、响应和异常样本 |
| blueprints/ | 搜索落表、异步抓取提交、定时收取等模板 |
| docs/ | 发布说明、联调记录、审查清单 |

借鉴现有实现的协议和测试案例，不把 Make 包运行时绑定到 n8n/Dify 项目。维护发布版本、Schema 版本和稳定模块 ID，避免已有场景因字段改名失效。

## 12. 实施阶段与验收

### P0：验证会改变方案的前提

- 在目标 Make 账号检查应用开发能力和自定义 IML 权限；创建私有测试应用，使用官方扩展克隆到本地。
- 用账户 API Key 和 SERP Token 分别测试只读连接校验，以及搜索/提交/查询/下载各接口，形成真实的兼容矩阵。
- 验证原生嵌套字段、createJSON/表单序列化、引擎切换和输出 Interface；不假定本地 JSON 校验能替代 Make 执行。
- 验证 Schema 403 的环境原因、SDK operations 的实际内容和下载响应形态。

验收：能够明确决定哪些步骤只用原生 IML，哪些需要申请自定义函数，以及是否确实需要后端小改动。

### P1：最小纵向闭环

实现五个模块，先覆盖 google、bing、yandex、duckduckgo，以及一个 URL 抓取和一个关键词抓取。交付真实可导入的异步提交/收取模板。每个付费试验限定最小输入与记录数。

### P2：扩大到首版完整范围

生成并检查全部 34 引擎字段，覆盖 7 个抓取动作；补主要输出映射、异常处理、脱敏、来源统计、Schema 快照更新规则及英文用户文案。

关键验证：缺失必填/互斥条件、多选与对象编码、HTTP 200 业务失败、Running→Ready/Failed、提交结果未知、无此任务持续 Running、错误下载域名、空结果/部分错误、大结果、断点恢复和下游去重。只读操作与收费操作分别验证重试行为。

### P3：分发与审核

私有测试 → 发布为可邀请安装应用 → 客户验证 → 提交目录审核。

发布邀请链接与官方目录审核是两个阶段。官方说明发布后不能自行恢复私有，也不能删除已发布组件，所以先清理试验模块并固定模块 ID。审核材料包括 API 文档、品牌信息、支持渠道、每个模块的测试场景及近期执行日志；上线前再检查目录是否已经存在同服务应用。[可见性与分发](https://developers.make.com/custom-apps-documentation/create-your-first-app/app-visibility)、[申请审核](https://developers.make.com/custom-apps-documentation/app-review/request-app-review)

以上是实施顺序，不包含 Make 审核或函数权限申请的时间承诺。当前尚未实施，下一步最值得做的是 P0 平台与认证验证，然后锁定详细开发计划。
