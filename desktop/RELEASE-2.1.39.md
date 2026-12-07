# 2.1.39

发布日期：2026-12-07。

- 零售列表订单内容区固定显示“分类”，可直接选择、搜索或清空，不必进入编辑页。沿用无边框样式，支持撤销、保存错误提示和并发冲突检查。现有顶部分类筛选继续生效。
- 分类修改在服务端验证现有有效分类ID，不能引用已删除或不存在的分类。
- AI分类规则：茶歇（含明确同音写法）优先；含蛋糕字样统一归定制蛋糕，包括固定口味蛋糕。商品名称与分类仍是独立字段。
- 历史数据修复脚本：server/src/maintenance/backfill-retail-categories.ts。先按标题和商品摘要识别，无法匹配时检查详情。不匹配不猜测，软删除订单不修改。脚本默认只预演，写入必须加 --apply 和 CATEGORY_BACKUP_DIR，事务内先备份再修改，仅更新 category_id。

## 生产数据与验证

- 修复前54条未删除订单：定制蛋糕12条、茶歇4条、未分类38条。
- 补齐18条原未分类订单：定制蛋糕14条、茶歇4条；修改前数据保存在服务器私有目录 /var/backups/tmy-phase2/retail-category-20261207/data/before.json。
- 修复后：定制蛋糕26条、茶歇8条、未分类20条。每条修改都校验商品金额与运费不变，保持原修改时间。重跑预演变更数0，线上真实分类筛选逐条核对通过。
- 服务端只部署 tasks.js、retail-cell.js、ai-draft.js 和新增 retail-category.js，原代码备份 /var/backups/tmy-phase2/retail-category-20261207/code.tar.gz。无数据库结构迁移。
- 服务端126项与客户端110项测试通过，两端严格类型检查与构建通过。
- Windows安装包解包后17个构建文件与本地逐字节一致，ASAR、版本、大小、SHA-512与blockmap校验通过。
- 沿用现有静默更新流程，未改安装器；未进行Windows真机覆盖安装验证。

安装包：113103245字节。
SHA-256：64c394fecd033ef60933d59335b9d6cf1f727495b35e3b852ad7fc48b5abe480。

发布完成：Windows stable已切换至2.1.39；线上文件SHA-256与本地一致，公网清单逐字节一致，安装包HEAD 200、Range 206、长度和文件头正常。旧清单备份：/var/backups/tmy-phase2/latest-before-2.1.39-20261207.yml。

下载：https://114.215.185.184/updates/windows/stable/TMY-TRI-Manager-2.1.39-x64-Setup.exe
