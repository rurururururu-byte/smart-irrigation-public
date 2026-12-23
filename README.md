# 智能农业环境监测与灌溉决策 · V0.1

[打开在线原型](https://rurururururu-byte.github.io/smart-irrigation-public/)　·　[体验智能灌溉](https://rurururururu-byte.github.io/smart-irrigation-public/decision.html)

在线版使用公开历史数据与浏览器模拟。可选择示范区、查看曲线、启动模拟灌溉并停灌核对记录。刷新或离开灌溉页会重置模拟。页面不连接真实设备，不需要账号或密码。叶片识别在浏览器内运行，请使用示例图片体验。

发布使用独立的 `gh-pages` 分支。在已生成演示数据库、帕尔马历史库和预测文件的公开版项目根目录运行 `PYTHONPATH=. python3 pages/build.py /tmp/irrigation-site`，输出目录须为空。仅发布检查后的静态产物，请勿发布本机工作目录、授权文件或数据库。

## 提交07 · 可运行原型 V0.1

在工程根目录使用 Python 3.9（复验版本 3.9.6）。首次安装依赖需联网。已有虚拟环境可直接激活。请在交付副本中重建演示数据，避免覆盖正在使用的实验库。

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt -r requirements-ml.txt
python -m pip check
python fetch_parma.py
python -m irrigation.replay
python -m irrigation.lab
python -m unittest discover -v
python -m uvicorn irrigation.api:app --host 127.0.0.1 --port 8055 --no-access-log
```

打开 http://127.0.0.1:8055/ 。若原服务占用该端口，先复用原服务；其他端口仅适合离线模块，云端入口会拒绝请求。原始数据、前端资源、预测和叶片模型均随包提供。仅重训次日预测时运行 python -m irrigation.forecast。下文旧阶段训练规模和效果仅供比较，叶片使用 V2.0，四作物十一类、训练 1567 张，固定图库 125 张。

### 驾驶舱演示
首页展示所选时刻的模拟墒情、温度、三区累计确认量与异常分区。累计水量在收到关闭确认后计入。历史监测已移到 /history.html。
1. 点击“演示 A 区漂移告警”，观察 00:40 的异常，再进入智能决策建议查看保护原因与三种策略的全日对照。
2. 进入异常告警中心，选择“待核验”，导出当前筛选结果或点击回放。默认汇总所选分区和策略的所有场景，故障注入集中在 A 区。不同场景是独立实验。
3. 从实验室返回驾驶舱，分区、策略、场景、时间保持一致。切换到正常场景后可拖动时间轴、播放或回到起点。
4. 在已安装 Playwright 的环境运行 node verify_hub.cjs 浏览器可执行路径 8055 截图目录，目录须已存在。测试不调用设备控制接口。

从历史监测选择 C 区水表，切换到墒情预测和分区回放，区域跟随导航。回放切回 A 区，查看采样、事件编号与模拟开关回执。进入灌溉实验室选择回执超时或缺测，点事件表时间定位对应曲线。跨数据源只传分区字母。历史湿度 %RH 不直接套用仿真 %VWC 阈值。叶片照片本机处理。设备查询仅在获得授权后读取，不控制硬件。管理员远程授权独立试验不在本次交付范围。

浏览器自动复验可选，需本机 Node、Playwright 与兼容的 Chromium。保持服务在 8055，另开终端执行下列命令。请把路径换成实际可执行文件，截图目录须预先创建。

```sh
mkdir -p screenshots
node verify07.cjs /path/to/chromium 8055 screenshots
```


## 历史阶段说明与复现实验


[历史看板](http://127.0.0.1:8055/) 展示帕尔马 77 天实测记录，[模拟回放](http://127.0.0.1:8055/demo.html) 用T02-A 合成数据验证分区灌溉。历史看板和模拟回放只使用本地 SQLite，安装依赖后可离线运行。易微联查询单独联网，不会驱动阀门或改写两套本地数据。

## 从项目根目录启动（macOS）

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m pip check
python fetch_parma.py
python -m irrigation.replay
python -m uvicorn irrigation.api:app --host 127.0.0.1 --port 8055 --no-access-log
```

历史监测页显示历史曲线。打开 [模拟回放](http://127.0.0.1:8055/demo.html)，切换 A、B、C。A 区 08:20 至 08:30 显示灌溉区间，B、C 区均为 0 L。按 Control+C 停服。

服务运行时在项目根目录另开终端执行 `.venv/bin/python verify.py`。脚本重建演示快照三次并通过 HTTP 检查结果，末行应出现 PASS。请勿将生产数据存进 demo.sqlite。


## 自动复验

安装依赖后运行 `python -u audit05.py`。脚本会在临时目录重建双库，检查 21 组历史查询、非法参数、模拟阈值、回执与结算，并自动停止临时服务。

[双库字段字典](evidence/data-dictionary.md) · [依赖许可](evidence/licenses.txt)

| 接口 | 数据 |
|---|---|
| GET /api/history?zone=A&metric=soil | 历史土壤湿度，追加 day=2023-07-24 查询单日 |
| GET /api/samples?zone=A&metric=moisture | 模拟含水率 |
| GET /api/runs/T02-A/summary | 模拟命令、回执和用水量 |



## 可选的云端只读验证

在同一浏览器打开[易微联设备](http://127.0.0.1:8055/cloud.html)，使用自己的应用凭据授权。平台注册的回调地址须为 `http://127.0.0.1:8055/api/ewelink/callback`。仅在本机运行，关闭访问日志以免记录回调参数。请勿提交凭据、回调链接或设备标识。

页面按区域显示自有、共享、群组和其他条目。默认清单和各家庭可能重叠，不能将各行相加。空清单只说明当前查询没有可见条目。清除本机授权或重启服务后需重新登录。未获得设备时可独立运行 `.venv/bin/python -m unittest test_ewelink` 验证模拟授权与分页。

## 帕尔马历史库

来源为 Belli 等的 [IoT-based Dataset of a Tomato Cultivation Under Different Irrigation Regimes，V2](https://doi.org/10.17632/35wh56287y.2)，CC BY 4.0。原始文件和说明保存在 data/parma。运行 `python3 fetch_parma.py` 校验并重建 parma_v2.sqlite，原始文件缺失时从官方整包下载。见[导入日志](evidence/parma.txt)。

soil、environment、meter、indicators 保存原始指标，source_row 指向 CSV 行号。跳过 4 行重复表头，空值及 NULL 转为数据库空值。各表加后缀 _local 即对应查询视图，种植带 1/2/3 映射 A/B/C，环境与日指标共享。原时间戳为毫秒，本试验期间意大利当地时间为 UTC+2。

```sql
SELECT zone, local_time, humidity, temperature
FROM soil_local WHERE zone='A' ORDER BY ts_generation LIMIT 10;
```

土壤湿度按原说明保留 %RH，不能直接套用模拟体积含水率阈值。水表 current_volume 保留原量级，C 区出现 3 次下降，未作差分结算。历史库独立于演示库，[历史监测](http://127.0.0.1:8055/history.html) 展示历史数据。点击日趋势圆点或选择日期查看原始采样。水表取每日末次读数，其余按日平均，单日曲线超过 20 分钟的间隔留空。


## 离线训练与仿真

默认使用帕尔马 V2 实测 CSV。运行 `python -m irrigation.train` 重新生成 [训练结果](static/training.json)，打开[离线训练与仿真](http://127.0.0.1:8055/training.html)。执行 `python -m unittest test_training test_ewelink` 验证复现、时间切分及可选授权逻辑。管理员入口保留，离线流程不需要登录。

按试验当地日期聚合，跳过重复表头，过滤缺失和不在 (0,100] 内的湿度值。每天至少 100 条读数，连续日期才配对。前 56 天按区拟合一元线性回归，后 21 天每天使用前日实测值做一步预测。训练目标的下四分位数仅作模拟巡检阈值。未做现场标定，不把 %RH 换算为体积含水率。T02-A 继续用合成数据独立测试开关、回执与结算。

测试集平均绝对误差（百分点），依次为回归与沿用前日值：A 区 1.614 / 1.227，B 区 1.447 / 1.136，C 区 0.917 / 1.043。仅 C 区回归优于对照。不能据此推断节水效果。

## 灌溉实验室

运行 `python -m irrigation.lab` 重建 lab.sqlite、static/lab.json 与 static/compare.csv。启动看板后打开 [灌溉实验室](http://127.0.0.1:8055/lab.html)。使用 `python -m unittest -v test_lab test_training test_ewelink` 离线复验。回放读取预计算结果，切换场景不写入真实设备。

独立合成场景按 500 L 等效根区体积建模，每 10 分钟灌溉增加 20 L，白天每步损失体积分数 0.002，其余时段 0.0008。三区初始值为 19%、22.5%、24.5%。固定策略启动阈值为 20%，分区阶段策略依次使用苗期 18/19/18%、开花 20/21/20%、膨果 22/23/22%。每 8 小时切换阶段只为演示。以上均为教学参数，不能用于田间处方。未知回执按未开阀假设推演，另列未知，不代表实际用水为零。

### 三策略复验
运行实验室脚本生成 81 个分区场景。短脉冲沿用固定启动线，单次限时 10 分钟。CSV 中模型入水由每步阀门模拟状态计算，确认量只累计已确认结束的事件。期末与初始含水率之差乘以 500 L 得到储水变化，净消耗为入水减储水变化。当前外部损失固定，模型未描述深层渗漏，不能用单日入水降幅推断节水率。模型回放不控制硬件。

### 提交06 墒情预测增补
页面 /training.html 读取预计算的 /forecast.json。/forecast.csv 提供模型对照。仅重训时需另装依赖，复现环境为 macOS arm64、Python 3.9.6。旧命令 irrigation.train 保留单变量结果，不会更新新版页面。

```sh
python -m pip install -r requirements-ml.txt
python -m irrigation.forecast
python -m unittest -v test_lab test_training test_ewelink test_forecast
```

固定随机种子 6。随机森林 80 棵树，深度 4，叶节点至少 3 个样本；梯度提升 40 轮，深度 2，学习率 0.05，叶节点至少 3 个样本。以当地日期聚合非零有效湿度与土温，分别要求每天至少 100 条。仅使用前一天的均值。三次扩展窗口验证起始日分别为 8 月 3、10、17 日，每次 7 天。按验证期 MAE 选择模型，在 8 月 24 日前的全部可用样本上重训，之后 21 天逐日使用前日实测值，不滚动更新模型。该时段在旧版已用于评估，不是新的独立外部数据。

### FR-E-04 番茄叶片三分类
启动后打开 [叶片识别](http://127.0.0.1:8055/leaf.html)。浏览器使用随包参数识别，图片仅在本地解码。点击清除移除当前预览和分数。页面仅适合单叶居中、背景简单的番茄图像，不能排除其他病害。

来源为 [PlantVillage 数据集](https://github.com/spMohanty/PlantVillage-Dataset)，Mohanty、Hughes 与 Salathé，参见[原论文](https://doi.org/10.3389/fpls.2016.01419)与[作者数据卡](https://github.com/spMohanty/PlantVillage-Dataset/blob/master/README_HF.md)。按 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) 标注，样本索引和衍生模型同许可。随附 60 张留出集演示图。data/leaf_sources.json 记录来源 URL、上游 Git blob 校验值及作者 leaf-map.json 分组。每类对 GitHub 目录返回的前 1000 项按种子 606 打乱，只取分组唯一明确的叶片，每组一张，前 80 张训练、后 20 张留出。自定义子集，不等同于官方全量基准。

重训使用 Python 3.9 和 requirements-ml.txt，执行 python -m irrigation.leaf /private/tmp/leaf06。首次下载需要网络，也可将相应 JPEG 按索引中的文件名放入缓存目录。若上游内容变化将停止校验。训练缩放到 256 像素，中心 192 像素提取颜色、通道差及相邻像素变化，共 234 维；标准化只拟合训练集，三类逻辑回归 C=0.05。离线测试执行 python -m unittest -v test_leaf test_forecast test_lab test_training test_ewelink。页内和 Python 在 60 张留出图上均正确 52 张；浏览器解码器和缩放算法可能导致其他图片分数不同。未评估跨设备泛化能力。

叶片页可点击「选择示例图片」，使用60 张随机混排的编号留出图（每页 12 张）演示，与上传本地图片使用相同推理流程。随附 60 张 PlantVillage 原图（仅改名），来源与 CC BY-SA 3.0 许可见 static/leaf-examples/sources.txt。训练照片不随包分发。

### 多作物识别增补
/leaf.html 统一使用四作物联合模型。原番茄专项模型仅保留作离线对照。默认图库共 125 张，均为留出样本，混合显示编号。选择图片后展示 11 个组合中得分最高的三项；最高分低于 65% 的复核提示属于界面启发式规则，不是校准后的置信区间。系统不能排除未知类别。

数据来自上述 PlantVillage 彩色子集（CC BY-SA 3.0），图片只改名，索引、衍生模型沿用同一许可。原图链接见 static/leaf-examples/sources.txt。data/crop_sources.json 各列为缓存文件名、叶片分组、来源、Git blob 校验值、作物、状态、是否测试。仅采用成功下载且通过 SHA 校验的样本。选择规则为保留原番茄分组，新增类别按固定种子 606 打乱后每叶片取一张，每五张留出一张，个别资源下载不完整导致样本量不均。仅使用 496 张训练图拟合标准化与加权逻辑回归，C=0.05。125 张测试图中作物判对 105 张，作物与状态同时判对 95 张；小样本、受控背景下的结果不能替代田间验证。

运行 python -m irrigation.crops /private/tmp/crops 重训（需安装 requirements-ml.txt，未缓存的照片需要联网）。离线运行 python -m unittest -v test_lab test_forecast test_training test_leaf test_crops test_ewelink 可复核分组、图库校验值和混淆矩阵。浏览器识别无需联网，上传图片不进入训练集。

### 叶片页更新 · 画质检查和范围外拒识

当前 /leaf.html 采用冻结 MobileNet V1 0.25（224 像素）和加权逻辑回归。旧版颜色特征模型仅用于离线比较。图片在浏览器本地处理。短边不足 128 像素、透明区域过大、亮度极端或中心细节不足时不推断；其余图片若与训练特征的最大余弦相似度低于训练集留一最近邻的第 5 百分位，或最高评分低于 0.65，页面不给分类。此方法不能保证区分所有非叶片、陌生作物和新病害。

沿用 125 张留出图，在原训练集补入 90 张不同叶片的番茄样本，训练共 586 张。范围外测试另取 30 张草莓叶片，不参与拟合。索引分别见 data/vision_sources.json 和 data/unknown_sources.json。均来自 PlantVillage，图片及其衍生数据沿用 CC BY-SA 3.0。保留原四种作物 11 类。新增样本来自公开数据集，未取得实地拍摄训练集。

复现需项目虚拟环境、requirements-ml.txt 和 Node.js。第一次补齐缓存需要联网。请使用专用缓存目录，不要提交图片缓存、RGB 或中间向量。

```sh
mkdir -p /tmp/leaf-training
python -m irrigation.encode data/vision_sources.json /tmp/leaf-training /tmp/leaf-training/input.rgb
node irrigation/embed.cjs /tmp/leaf-training/input.rgb /tmp/leaf-training/features.json
python -m irrigation.vision /tmp/leaf-training/features.json
python -m unittest -v test_vision test_lab test_training test_ewelink test_forecast test_leaf test_crops
```

离线测试 125 张，正确 87、错误 5、拒识 33。隔离 Chromium 浏览器复验正确 87、错误 4、拒识 34。两种路径的图像解码、缩放与质量判据不同。浏览器在 30 张草莓图片中拒识 28 张、误判 2 张。不能把已给出判断的正确率作为全部上传图片的准确率。

### 反馈训练与批量测试

在本机 127.0.0.1:8055/leaf.html 选图。只有确认或纠正为 11 个支持类别之一的样本才保存。无法确定的照片请跳过。原图不持久化，特征向量、SHA-256 摘要、标注、首次预测、上传计数、版本与训练设置写入当前浏览器 localStorage，属于本地数据，不要在共享电脑保留。请单标签操作。可用“删除本机记录”一并清除。浏览器清理站点数据也会丢失训练记录。

手动训练可从一张标注开始。自动训练默认关闭，开启后每新增 10 张标注触发。每次从初始分类层出发，累计回放已确认样本，执行 5 轮交叉熵梯度更新；特征网络、相似度门槛与训练参考向量不变。相似度过低的图片即使补标仍可能被拒识。保留各版本样本截止位置以重建权重。候选在固定离线特征上比当前版本多判对且未增加误判，才提供手动启用选项。可恢复初始版。版本评估不包含浏览器画质筛查。

示例图库仅用于测试，重复上传相同文件或高度近似特征会拦截，无法保证识别所有变形副本。批量测试实际解码随机 10、30 或全部 125 张，拒识计入分母。标注统计使用提交反馈前的预测，分母只含人工确认的记录，不等于独立测试准确率。留出集不参与梯度更新，但反复用于版本选择后属于验证集，还需新样本检验泛化。重建索引可使用 python -m irrigation.feedback_index /tmp/leaf-training/features.json，输入顺序与 vision_sources.json 一致。

### 叶片识别 V2.0 训练扩容

上文旧版数据仅供对照。新增 981 张 PlantVillage 叶片，训练集由 586 张增至 1567 张。四种作物共 11 类，按叶片分组和文件哈希去重，保留原 125 张验证图和 30 张范围外草莓图。来源见 data/vision_sources.json，沿用 CC BY-SA 3.0。马铃薯健康类只有 25 张，类别仍不均衡。

按前述步骤重新编码后，在拟合前执行 `python -m irrigation.selection /tmp/leaf-training/features.json`。训练集内分层四折验证，以正确数减去两倍错误数选取参数，C 为 15、45、90、180 时分别得 1102、1172、1196、1188 分，采用 90。保留 0.65 判定线和训练集近邻相似度第 5 百分位门槛。浏览器升级时保留原标注，归档旧训练记录，基于新模型重新验证累计标注，由用户手动启用候选版本。

|复验路径|正确|错误|拒识|全部样本正确率|
|---|---:|---:|---:|---:|
|旧版浏览器|87|4|34|69.6%|
|新版浏览器|98|5|22|78.4%|
|新版离线|100|5|20|80.0%|

示例 02 的数据集标签为番茄晚疫病。该类评分从 15.5% 升到 57.2%，排名第一，仍计为拒识。30 张范围外草莓图误判由 2 张增加到 5 张。仅在支持的作物范围内演示，不能据此推断现场准确率或自动触发灌溉。

### 提交07复验 · 配对漂移检测

灌溉实验室选 A 区、固定、漂移。每 10 分钟比较一次同区模拟探头与未叠加偏差的模型值，单位为 %VWC。模拟器只向读数叠加偏差，检测器不读取故障标签。绝对偏差 ≥ 0.5 个百分点时暂停低墒计数。连续三次同向、绝对偏差逐次增大且首末相差 ≥ 0.4 个百分点时告警，平稳大偏差另记为持续偏差。已告警后连续两次绝对偏差 ≤ 0.3 个百分点才解除，解除当次从头累计低墒。缺测、参考不可用、采样中断会中断连续判定，未解除的告警仍保留。

验收时间点为 00:20 首次偏离、00:40 疑似漂移、01:00 恢复观察、01:10 重新计数、01:30 模拟开启。运行 python -m unittest -v test_drift 复验。参数仅用于教学。历史库和普通回放不具备同步参考，未对其启用此规则。实机需要经校准的同点参考测量及独立验证。
