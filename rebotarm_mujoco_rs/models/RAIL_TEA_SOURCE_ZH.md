# B601-RS + RXP45C + 胡桃木桌面 MuJoCo 场景

运行 `python3 run.py` 打开交互窗口，右侧 Control 面板可调滑台、6 个机械臂关节和夹爪。`python3 run.py --demo` 运行自动演示；`python3 run.py --headless --seconds 10` 运行无窗口数值测试。运行需要 Python、MuJoCo 和 NumPy；不会连接真实硬件。

所有显示网格、茶壶网格、纹理及 XML 已复制到本目录，移动整个目录即可运行。`rxp45c_b601rs.xml` 是主文件，`full_sim.png`、`rail_detail.png`、`camera_detail.png`、`teapot_detail.png` 为预览。`adapter_preview_v1.step` 和 `.stl` 是试装底座；底座安装与验证范围见上级目录 `README_zh.md`。

## 滑轨与限位

- 使用用户的 `RXP45模型集成.SLDASM` 及同目录对应零件提取保存的显示网格，包括轨道型材、皮带、从动端、驱动端、57 步进电机及支座、联轴器、两个光电组件；另从 `零件图/RXP45地脚组件.SLDPRT` 提取地脚。
- 本场景从组件集保存的型材实例提取到的长度是 **625 mm**，型材截面约 45 × 44 mm。用户单独的型材 SLDPRT 提取长度为 1325 mm；组件集包含多个分离的产品变体，不能仅凭这些文件确定你实物是哪种长度。当前选择 625 mm 实例，未拉伸其网格。
- C 滑台来自 `RXP45C-滑台组件-A0.3.STEP`，通过组件集的实例变换对齐并相对轨道转 180°。机械臂相对滑台转 45°。
- 57 步进电机及驱动端在原组件集里与所选轨道分开展示；本场景将该组沿轴线平移 90 mm 到轨道端部，属于基于模型的推定装配，不代表已核实具体实物配置。两个安装脚的位置也是假设的。组件集 76 个组件引用中，本次提取器报告 48 个已放置、25 个缺少缓存网格；其余涉及隐藏／抑制项等。仅选用能提取的上述零件，不能宣称完整装配已经 1:1 重建。
- 光电组件的外形和原组件集位置已展示，但它们**不具备真实的触发逻辑**，触发位置、挡片及电气状态尚未确认。滑台运动范围 ±200 mm 是保守的演示值，并非已核实的真实限位。`python3 set_stroke.py 300` 可创建 300 mm 范围的 `rxp45c_b601rs_custom.xml`；`python3 run.py --model rxp45c_b601rs_custom.xml` 运行。该脚本只允许 10–400 mm 演示范围，且不会缩放真实轨道。
- `source_conversion/extraction_report.json` 记录选中网格、三角形数和边界；`source_conversion/extract_real_rail.py` 使用随包附带的 [sldprt-export](https://github.com/XRTC5/sldprt-export) 读取指定本地 SolidWorks 文件。提取的是可视三角网格，不是可编辑精确 B-rep，网格可能包含开放边。第三方转换器 MIT 许可在同目录。

## 相机、桌面和茶壶

- 腕部支架使用用户指定的 `D405_305_V1_Level_Centered.stl`，装配位置采用本机 `gemini305_centered.urdf` 的名义 CAD 变换；摄像头本体仍是近似盒体，光学帧依据该 URDF 的 Gemini 305 名义位姿。实际相机型号、手眼标定和视场尚未核实。`wrist_rgb` 是 MuJoCo 相机，URDF +Z 光轴已转换为 MuJoCo -Z 视线。可打开 `wrist_rgb_preview.png` 看默认关节姿态下的视角。
- 胡桃木桌面使用程序纹理，桌面顶面 z=-63.4 mm；所选轨道型材底部 z=-43.4 mm，两者相差 20 mm。真实地脚网格安装位置为演示推定。
- 茶壶根据用户照片近似：玻璃壶、金属滤网、黑色盖子和长柄。手柄总宽 **14.96 mm**，包含上下黑色硅胶保护层的总厚度 **6.15 mm**；柄尾带小尖角。硅胶层与金属层各自厚度以及尖角长度为外观估计；壶身、盖子、柄长、材料、质量和惯量均为照片比例估计，不是测绘尺寸。茶壶是一个带自由关节的刚体，可与桌面和夹爪发生近似碰撞；壶盖、滤网和柄是整体一部分，不模拟拆卸或液体。玻璃杯体碰撞用简单胶囊骨架近似，不能代替精确接触模型。

## 仿真限制和验证

滑台、底座、型材、地脚、限位、摄像头及大部分轨道零件为显示网格，不参与完整碰撞；滑轨与桌面使用近似盒体碰撞；机械臂碰撞继承原仿真资源。滑台、底座与臂的质量／惯量未重新辨识，位置伺服与重力补偿参数仅用于演示。场景不能用于判断机械强度、真实行程、光电限位、完整干涉、安全距离或真机控制。

做过的检查：10 秒自动轨迹状态保持有限且 MuJoCo 警告数为 0；茶壶落桌后在 5 秒测试中保持竖立。更改布局、速度或目标后仍可能发生碰撞，请勿直接将仿真轨迹用于实机。

RS 机械臂来源：<https://github.com/Seeed-Projects/reBot-DevArm>；本机模型 `reBot_RS_Sim`。平视支架来源见 `source_conversion/GEMINI305_BRACKET_LICENSE.txt` 和用户本地 `reBot_RS_Camera-Follow/models/wrist_camera/README.md`；原资源许可证另见 `CERN-OHL-W-2.0.txt` 和 `THIRD_PARTY_MODELS.md`。
