# npm 自动发布维护手册

本项目参考 idux-charts：Changesets 汇总版本与 CHANGELOG，机器人维护 release PR，由维护者手动 rebase 合并；合并后的 main 通过验证，再由 GitHub Actions 使用 npm OIDC 发布。发布工具使用 Changesets CLI 3、Changesets Action 2、Node 24、pnpm 10 与 npm 11。数据包继续在 Node 20、22、24 上验证。

## 流水线如何运行

1. 代码评审完成、准备发版时，用 `pnpm changeset` 编写英文说明，选择 `@idux/geo-areas` 及升级级别，随 PR 合并到 main。仅 CI、文档等改动无需添加发包 changeset。数据更新 PR 仍不自动产生 changeset。
2. main 的 **CI** 完成后触发 **Release**。只有上游 main 的成功 push CI 能进入发布规划，PR 和 fork 不执行发布写操作。它要求同一个提交的 **CI 与 CodeQL** 最新运行均成功；CodeQL 尚未完成时最多重试约五分钟。
3. `RELEASE_ENABLED=true` 时读取 Changesets。存在实际版本变更则创建或更新草稿 PR，标题为 `chore(release): v<version>`，分支为 `changeset-release/main`。PR 包含版本、CHANGELOG、已消费 changeset 和必要的锁文件更新。仅有空 changeset 时跳过。
4. 维护者将草稿标为可评审，检查内容、等待 PR CI 与 CodeQL，通过 **rebase** 手动合并。机器人不会批准、自动合并或直接推送 main。
5. main 再次通过验证且已无 changeset 时，若 `NPM_PUBLISH_ENABLED=true`，进入 **npm** environment。发布任务重新检查包，复核同一 SHA 的 CI / CodeQL，通过 OIDC 发布尚未发布的版本，创建 `@idux/geo-areas@<version>` 标签及 GitHub Release。
6. 版本 PR 更新和 npm 发布共用 `release-main` 写入锁，不中断进行中的任务，保留排队任务。每个任务固定检出规划时的 SHA，写入前检查远端 main；过时提交跳过。main 仍可能在检查后前进，此时已验证的固定提交仍是本次发布内容。

Pages 保留原有独立流程：main CI 成功后部署，与 npm 发布开关无关。无需重复派发文档构建。

## 一次性 GitHub 配置

在 [geo-areas 仓库设置](https://github.com/IDuxFE/geo-areas/settings) 操作：

| 项目             | 配置                                                                            |
| ---------------- | ------------------------------------------------------------------------------- |
| Actions 默认权限 | 继续保持只读；publish job 单独申请 Contents write、Actions read、ID token write |
| GitHub App       | 复用数据更新 App，仍仅授权 geo-areas 的 Contents、Pull requests 读写            |
| Actions Variable | `DATA_UPDATE_APP_CLIENT_ID`：现有 App Client ID                                 |
| Actions Secret   | `DATA_UPDATE_APP_PRIVATE_KEY`：现有完整 PEM 私钥，无需新增 PAT                  |
| Environment      | `npm`，deployment branches 选择 selected branches，仅添加 branch `main`         |
| 可选审批         | environment 添加维护者为 required reviewer，允许时开启 prevent self-review      |
| 版本 PR 开关     | `RELEASE_ENABLED=true`：允许规划和维护 release PR                               |
| 发包开关         | `NPM_PUBLISH_ENABLED=true`：允许进入 npm 发布任务；首次配置完成前保持 `false`   |

App token 按需创建，限定仓库与 Contents / PR 权限，任务结束由 token Action 撤销。缺少或无效 App 凭证时创建版本 PR 的步骤失败，不回退到无法自动触发 PR CI 的 `GITHUB_TOKEN`。仓库现有 main 保护策略保持不变，App 不加入 bypass 列表。

旧 `publish.yml` 已由 `release.yml` 替代，手动推送 `v*` 标签不再触发发包。不要同时保留两套发布入口。

## 一次性 npm 配置

`@idux/geo-areas@0.1.0` 已存在于公共 npm registry，无需再做首次手动发布。使用拥有该包设置权限的 npm 账号，打开 [包设置](https://www.npmjs.com/package/@idux/geo-areas/access)，在 Trusted publishing 中添加：

| 字段                         | 值                                    |
| ---------------------------- | ------------------------------------- |
| Provider                     | GitHub Actions                        |
| Organization / user          | `IDuxFE`                              |
| Repository                   | `geo-areas`                           |
| Workflow filename            | `release.yml`，区分大小写，不填写目录 |
| Environment                  | `npm`，与 job 完全一致                |
| Allowed action（页面提供时） | `npm publish`                         |

发布依赖 GitHub hosted runner、`id-token: write`、Node ≥22.14.0 和 npm ≥11.5.1；流水线使用 Node 24、npm 11，启用 provenance。无需 `NPM_TOKEN` 或 `NODE_AUTH_TOKEN`。不要把 GitHub App 私钥当作 npm 凭证。包的 repository URL 保持 `https://github.com/IDuxFE/geo-areas`，与 OIDC 来源一致。

参考 [npm Trusted publishing 官方文档](https://docs.npmjs.com/trusted-publishers/)。配置的激活和过期要求以 npm 当前页面提示为准；首次成功验证 OIDC 后，可在 npm Publishing access 禁止传统 token 发包。

## 推荐启用顺序

1. 审核并手动 rebase 合并本流水线配置 PR，等待 main 的 CI 与 CodeQL 成功。
2. 确认 GitHub App 配置、`npm` environment 的 main 限制及 npm Trusted Publisher。
3. 先设置 `RELEASE_ENABLED=true`，保持 `NPM_PUBLISH_ENABLED=false`。在 Actions → **Release** → **Run workflow**，选择 **main**，验证版本 PR 和它的 CI 自动触发。
4. 审核版本 PR。当前已有的实际 changeset 包含 minor 更新，预计 `0.1.0 → 0.2.0`；以 PR 的实际版本规划为准。检查所有待发布改动、数据许可和 CHANGELOG。
5. npm 信任配置确认后设置 `NPM_PUBLISH_ENABLED=true`，再手动 rebase 合并版本 PR。main 检查成功后自动发包；如配置环境审批，在 Actions 批准此次 deployment。
6. 验证 **Release → Publish to npm** 成功，并核对以下结果：

```sh
npm view @idux/geo-areas version dist-tags dist.integrity --registry=https://registry.npmjs.org
npm view @idux/geo-areas@<version> dist.attestations --registry=https://registry.npmjs.org
gh release view '@idux/geo-areas@<version>' --repo IDuxFE/geo-areas
```

本地可运行 `pnpm exec changeset status` 查看规划；该命令可能需要本地 main 分支。`pnpm version:release` 会真实修改版本和消费 changeset，仅在准备手工版本 PR 或临时验证目录中运行，不要在正常开发工作区试跑。

## 重试和暂停

- 检查尚未完成、网络失败或取消：在 main 手动运行 **Release**。它使用派发时的 SHA，重新要求该提交存在成功的 push CI / CodeQL。只重跑失败 job 也保留原 SHA；main 已前进则跳过。
- npm 404 / E403：先检查 workflow filename、owner、repository、environment、allowed action 和 npm 信任状态，避免盲目升版。GitHub App 只处理版本 PR，不能修复 npm OIDC 配置。
- npm 已发布但标签或 GitHub Release 创建失败：Changesets 重试会跳过已发布版本，可能不会补建 Release。先核对 npm 版本、原发布日志中的 SHA 和 CHANGELOG；由维护者在对应 SHA 补建 `@idux/geo-areas@<version>` 标签和 GitHub Release，不重新升版，不移动已有标签。
- `RELEASE_ENABLED=false` 暂停后续规划与写入；`NPM_PUBLISH_ENABLED=false` 只暂停后续 npm 发布，版本 PR 仍可维护。已经启动或已进入审批等待的运行需另行取消；变量修改不会撤回已开始的发包。npm 已发布版本不可覆盖。
- 不要通过删除实际 changeset 来推迟发布。未消费的 changeset 留在 main，版本 PR 可以继续汇总多个功能 PR；选择何时合并版本 PR 控制发布节奏。
