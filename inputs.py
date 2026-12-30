"""Validated user inputs for the local site and simulation."""
import math

COMMAND = '帮我整理会议室'
PHASES = (0, 611, 938, 1549)
MODES = {'off': '无增阻', 'drag': '滚动增阻', 'swivel': '转向增阻', 'bind': '强增阻'}

def number(value, lo, hi, label):
    if type(value) not in (float, int) or not math.isfinite(value) or not lo <= value <= hi:
        raise ValueError(f'{label}须在 {lo} 到 {hi} 之间')
    return value

def shape(obj, keys):
    if not isinstance(obj, dict) or set(obj) != set(keys.split()):
        raise ValueError('场景字段不完整')

def validate(request):
    shape(request, 'command preset robot chairs trace')
    command = request['command']
    if not isinstance(command, str) or command.strip().rstrip('。！! ') != COMMAND:
        raise ValueError('请输入“帮我整理会议室”')
    preset = request['preset']
    if type(preset) is not int or preset not in (0, 58, 99):
        raise ValueError('请选择一个场景预设')
    trace = request['trace']
    if type(trace) is not int or trace not in range(5):
        raise ValueError('请选择控制延迟')
    robot = request['robot']
    shape(robot, 'x y')
    number(robot['x'], 61, 69, '机器人 X（cm）')
    number(robot['y'], -150, -88, '机器人 Y（cm）')
    chairs = request['chairs']
    if not isinstance(chairs, list) or len(chairs) != 2:
        raise ValueError('场景需要两把椅子')
    for i, chair in enumerate(chairs):
        shape(chair, 'x y yaw mode wheels onset duration gain turn stiffness')
        number(chair['x'], 68, 79, '椅子 X（cm）')
        number(chair['y'], *[(-87, -26), (26, 87)][i], '椅子 Y（cm）')
        number(chair['yaw'], -18, 18, '椅背偏航（°）')
        number(chair['stiffness'], 550, 2200, '网面刚度（N/m）')
        if not isinstance(chair['mode'], str) or chair['mode'] not in MODES:
            raise ValueError('请选择一种阻力类型')
        wheels = chair['wheels']
        if not isinstance(wheels, list) or any(type(w) is not int or w not in range(5) for w in wheels):
            raise ValueError('脚轮编号须为 0 到 4')
        if len(set(wheels)) != len(wheels) or bool(wheels) != (chair['mode'] != 'off'):
            raise ValueError('请选择不重复的增阻脚轮，或关闭增阻')
        number(chair['gain'], 1, 18, '滚动阻力倍率')
        number(chair['turn'], 1, 100, '转向阻力倍率')
        for label in ('onset', 'duration'):
            number(chair[label], .20 if label == 'onset' else .02, 12.22, '增阻时间（秒）')
            if abs(chair[label]*50-round(chair[label]*50)) > 1e-6:
                raise ValueError('增阻时间须是 0.02 秒的整数倍')
        if chair['onset'] + chair['duration'] > 12.22 + 1e-8:
            raise ValueError('增阻窗口须在该把椅子的 12.22 秒执行阶段内结束')
    if not 52 <= chairs[0]['y']-robot['y'] <= 72:
        raise ValueError('首椅须位于机器人沿桌方向前方 52–72 cm')
    if not 97 <= chairs[1]['y']-chairs[0]['y'] <= 144:
        raise ValueError('两把椅子的沿桌间距须在 97–144 cm 内')
    return request
