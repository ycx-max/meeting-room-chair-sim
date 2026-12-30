# Meeting Room Chair Sim

可在本机运行的双椅整理仿真网页。拖动机器人和椅子，调整初始偏航、间距、脚轮、阻力倍率、起止时间和网面刚度，再输入「帮我整理会议室」运行。MuJoCo 实时计算接触、万向轮滚动与转向、椅座回转及七条弹性靠背条带的形变。完成后可以逐帧播放、查看指标并下载回放。

## 效果展示

![MuJoCo 仿真中，机器人从侧面推入第一把椅子，沿桌换位后推入第二把椅子](demo/two-chair-preview.gif)

默认「对齐双椅」场景中，机器人依次从侧面推入两把椅子，两把椅子的最终入桌深度均为 32.88 cm。上图为加速回放。[下载原速 MuJoCo 视频（31 秒）](https://raw.githubusercontent.com/ycx-max/meeting-room-chair-sim/main/demo/two-chair-demo.mp4)

## 在你的电脑上运行

从 [GitHub 下载 ZIP](https://github.com/ycx-max/meeting-room-chair-sim/archive/refs/heads/main.zip) 并解压，在解压目录执行以下命令。Python 3.11 或 3.12，已在 Linux x86-64 / Python 3.12 上验证。

Linux / macOS

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python server.py --no-video
```

如果 Linux 发行版将 `venv` 单独打包，请先安装与 Python 版本匹配的虚拟环境组件，例如 Ubuntu 24.04 上的 `python3.12-venv`。

Windows PowerShell

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe server.py --no-video
```

打开 [http://127.0.0.1:8765](http://127.0.0.1:8765)。首次安装依赖后，轨迹和指标可离线运行，无需 GPU 或 SSH。若 8765 已被占用，启动时加 `--port 8766` 并打开终端显示的地址。浏览器需支持 `DecompressionStream`，可使用近期的 Chrome、Edge 或 Firefox。

### 运行第一轮

1. 选「对齐双椅」，输入「帮我整理会议室」并点击「开始仿真」。默认设置下，两把椅子的入桌深度约为 33 cm。
2. 修改椅距、偏航或增阻设置，再开始一轮。每把椅子的增阻起止时间以各自的推椅阶段为基准。
3. 用时间轴逐帧查看椅子轨迹和带载近停时刻。结果区可下载轨迹数据。生成 MP4 后也可以直接分享视频文件。

### 生成 MP4

把上面的依赖文件换成 `requirements-video.txt`，启动时去掉 `--no-video`。评分先出现，视频渲染随后完成。在无桌面的 Linux 环境，视频默认使用 EGL，可以通过 `MUJOCO_GL=osmesa` 选择 OSMesa（需安装系统运行库）。渲染失败时，页面仍能播放俯视轨迹并读取评分。其他平台的视频渲染需要当地可用的 OpenGL 环境。

## 如何读结果

- 终态到位要求每把椅子的入桌深度 25–40 cm、绝对偏航 ≤4°、绝对横偏 ≤5 cm。它衡量这个简化场景的终态几何。
- 增阻用脚轮转动和转向关节的阻力建模。红圈表示有推头载荷且脚轮和椅子速度降至阈值的帧。控制延迟可以设为 0–80 ms。
- 配置、紧凑轨迹、评分、日志和可选 MP4 写在 `runs/<回合编号>/`。`--runs` 可指定输出目录。带回合编号的 URL 可恢复同一台电脑上的结果。

## 代码

机器人底座以运动学方式换位，控制器从仿真状态计算推头的目标位置，接触和轮阻由 MuJoCo 求解。独立版适用于物理演示，原实验的 GR00T 60k、Sensor12k/YAM 执行器、四路 RGB、训练数据和真机资产需要各自的运行环境。

`server.py` 处理本机网页、参数校验与回合队列。`simulation.py` 生成 MJCF 实体、运行闭环控制并记录 50 Hz 轨迹。`index.html`、`app.js`、`topview.js` 负责场景编辑和回放。源代码采用 [MIT 许可证](LICENSE)，依赖各自保留上游许可。
