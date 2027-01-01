#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
像素素材生成器（0 外部美术依赖，纯代码绘制低分辨率像素画）。
输出：
  assets/sprites/*.png   透明底 PNG（1x 原始像素，由渲染端按整数倍最近邻放大）
  assets/manifest.json   icon_id -> 文件 / 尺寸 / 眨眼帧
  public/assets/         同步一份给 Remotion 静态服务
运行：python scripts/gen_assets.py
"""
import json
import os
import shutil
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPRITE_DIR = os.path.join(ROOT, "assets", "sprites")
PUBLIC_ASSETS = os.path.join(ROOT, "public", "assets")

T = (0, 0, 0, 0)

def C(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)

# 统一调色板（与主题 pixel_grid_orange 呼应）
INK = C("241C33")
INK_SOFT = C("4A4160")
CREAM = C("FFF7E8")
FUR = C("F7D9A0")
FUR_D = C("E2A45E")
FUR_L = C("FFECCB")
ORANGE = C("F47B2A")
ORANGE_D = C("C4531A")
ORANGE_L = C("FFB166")
MINT = C("8FE0BE")
MINT_D = C("2F8F6B")
MINT_L = C("DDF7EA")
AMBER = C("FFD166")
AMBER_D = C("B07A12")
SKY = C("BFE6F5")
SKY_L = C("EAF6FF")
BLUE = C("63B3ED")
BLUE_D = C("2F5FA8")
RED = C("E85A4F")
RED_D = C("A83030")
RED_L = C("FF8A7A")
PINK = C("FFB5C2")
PINK_D = C("E0708A")
GRAY = C("9AA0B4")
GRAY_L = C("D8DEE9")
GRAY_D = C("5A5F73")
SLATE = C("3A3F58")
DARK_SCREEN = C("28243E")
BROWN = C("B97A4A")
BROWN_L = C("D89A64")
BROWN_D = C("7A4E30")
GREEN = C("54B26A")
GREEN_D = C("2E784E")
GREEN_L = C("9BE08F")
YELLOW = C("FFE27A")
YELLOW_D = C("D9A93A")
WHITE = C("FFFFFF")
PAPER = C("FFF1D6")
WOOD = C("C98B54")
WOOD_D = C("8E5A34")
WOOD_L = C("E3AE78")
WALL = C("FFE7B8")
INTERIOR = C("FFDC9A")
LANTERN = C("F05B48")
LANTERN_D = C("B5382E")


class Art:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.img = Image.new("RGBA", (w, h), T)
        self.d = ImageDraw.Draw(self.img)

    def r(self, x, y, w, h, c):
        if w <= 0 or h <= 0:
            return
        self.d.rectangle([x, y, x + w - 1, y + h - 1], fill=c)

    def rr(self, x, y, w, h, rad, c):
        self.d.rounded_rectangle([x, y, x + w - 1, y + h - 1], radius=rad, fill=c)

    def p(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.d.point((x, y), fill=c)

    def poly(self, pts, c):
        self.d.polygon(pts, fill=c)

    def line(self, x0, y0, x1, y1, c, width=1):
        self.d.line([x0, y0, x1, y1], fill=c, width=width)

    def save(self, name):
        self.img.save(os.path.join(SPRITE_DIR, name + ".png"))


# ---------------------------------------------------------------- 猫头（复用）
def draw_cat_head(a, ox, oy, blink=False, bandana=False):
    """在 (ox, oy) 处绘制约 28x25 的像素猫头（含耳朵与胡须）。"""
    # 胡须
    a.r(ox - 5, oy + 14, 4, 1, INK)
    a.r(ox - 4, oy + 17, 3, 1, INK)
    a.r(ox + 29, oy + 14, 4, 1, INK)
    a.r(ox + 29, oy + 17, 3, 1, INK)
    # 耳朵（墨线外轮廓 + 橙色耳廓 + 粉色耳窝）
    a.poly([(ox - 1, oy + 7), (ox + 3, oy - 2), (ox + 10, oy + 5)], INK)
    a.poly([(ox + 29, oy + 7), (ox + 25, oy - 2), (ox + 18, oy + 5)], INK)
    # 头轮廓
    a.rr(ox - 1, oy + 4, 30, 21, 5, INK)
    # 脸部毛色
    a.rr(ox + 1, oy + 6, 26, 17, 4, FUR)
    a.poly([(ox + 1, oy + 6), (ox + 3, oy + 1), (ox + 8, oy + 6)], ORANGE_L)
    a.poly([(ox + 27, oy + 6), (ox + 25, oy + 1), (ox + 20, oy + 6)], ORANGE_L)
    a.r(ox + 2, oy + 5, 2, 2, PINK)
    a.r(ox + 24, oy + 5, 2, 2, PINK)
    # 额头虎斑
    a.r(ox + 10, oy + 6, 2, 3, FUR_D)
    a.r(ox + 13, oy + 6, 2, 4, FUR_D)
    a.r(ox + 16, oy + 6, 2, 3, FUR_D)
    # 眼睛
    if blink:
        a.r(ox + 5, oy + 13, 4, 1, INK)
        a.r(ox + 19, oy + 13, 4, 1, INK)
        a.p(ox + 4, oy + 12, INK)
        a.p(ox + 9, oy + 12, INK)
        a.p(ox + 18, oy + 12, INK)
        a.p(ox + 23, oy + 12, INK)
    else:
        a.r(ox + 5, oy + 11, 4, 5, INK)
        a.r(ox + 19, oy + 11, 4, 5, INK)
        a.r(ox + 5, oy + 11, 2, 2, WHITE)
        a.r(ox + 19, oy + 11, 2, 2, WHITE)
    # 腮红 / 鼻子 / 嘴
    a.r(ox + 2, oy + 16, 3, 2, PINK)
    a.r(ox + 23, oy + 16, 3, 2, PINK)
    a.r(ox + 13, oy + 15, 3, 2, PINK_D)
    a.p(ox + 12, oy + 18, INK)
    a.p(ox + 13, oy + 19, INK)
    a.p(ox + 15, oy + 19, INK)
    a.p(ox + 16, oy + 18, INK)
    if bandana:
        # 白色厨师头巾
        a.rr(ox, oy + 3, 28, 5, 2, INK)
        a.r(ox + 2, oy + 4, 24, 3, CREAM)
        a.r(ox + 27, oy + 4, 3, 2, CREAM)
        a.p(ox + 28, oy + 6, INK)


# ---------------------------------------------------------------- 猫 + 笔记本
def cat_laptop(blink=False):
    a = Art(48, 48)
    # 地面硬投影
    a.r(6, 45, 36, 2, C("241C33", 56))
    # 尾巴（右侧卷起）
    a.r(35, 30, 7, 13, INK)
    a.rr(37, 24, 9, 10, 3, INK)
    a.r(36, 32, 4, 9, ORANGE)
    a.r(38, 26, 6, 8, ORANGE)
    a.r(39, 25, 4, 3, FUR_L)
    a.r(36, 32, 1, 6, ORANGE_D)
    # 身体
    a.rr(12, 25, 24, 20, 4, INK)
    a.r(14, 27, 20, 16, FUR)
    a.r(14, 27, 20, 3, ORANGE_L)
    # 笔记本上盖（面向观众的背面 + 贴纸）
    a.r(8, 27, 32, 13, INK)
    a.r(10, 29, 28, 9, SLATE)
    a.r(10, 29, 28, 1, GRAY_D)
    a.r(13, 31, 3, 3, MINT)
    a.r(33, 33, 3, 3, AMBER)
    # 小鱼贴纸
    a.r(21, 32, 6, 3, ORANGE)
    a.r(26, 31, 2, 1, ORANGE)
    a.r(26, 35, 2, 1, ORANGE)
    a.r(27, 32, 1, 3, ORANGE_L)
    a.p(22, 32, INK)
    # 底座
    a.rr(4, 39, 40, 4, 1, INK)
    a.r(7, 40, 34, 1, GRAY_L)
    # 搭在屏幕边上的两只爪子
    a.rr(12, 24, 8, 6, 2, INK)
    a.r(14, 25, 4, 3, FUR_L)
    a.rr(28, 24, 8, 6, 2, INK)
    a.r(30, 25, 4, 3, FUR_L)
    a.r(16, 26, 1, 2, FUR_D)
    a.r(31, 26, 1, 2, FUR_D)
    # 猫头
    draw_cat_head(a, 10, 1, blink=blink)
    return a


# ---------------------------------------------------------------- 挥手猫
def cat_wave(blink=False):
    a = Art(48, 48)
    a.r(7, 45, 35, 2, C("241C33", 56))
    # 尾巴
    a.r(33, 33, 7, 11, INK)
    a.rr(37, 28, 8, 9, 3, INK)
    a.r(34, 35, 4, 8, ORANGE)
    a.r(39, 30, 4, 6, ORANGE)
    a.r(40, 29, 3, 3, FUR_L)
    # 举起的右爪（挥手）
    a.rr(36, 22, 9, 12, 3, INK)
    a.rr(38, 12, 9, 13, 3, INK)
    a.r(38, 24, 5, 8, FUR)
    a.r(40, 14, 5, 9, FUR)
    a.r(40, 12, 5, 4, FUR_L)
    a.r(41, 12, 1, 2, PINK)
    a.r(43, 11, 1, 2, PINK)
    a.r(39, 22, 5, 2, FUR_D)
    # 身体
    a.rr(13, 24, 22, 21, 4, INK)
    a.r(15, 26, 18, 17, FUR)
    a.r(15, 26, 18, 3, ORANGE_L)
    a.rr(19, 30, 10, 12, 4, FUR_L)
    # 脚
    a.rr(14, 40, 9, 6, 2, INK)
    a.r(16, 42, 5, 2, FUR_L)
    a.rr(26, 40, 9, 6, 2, INK)
    a.r(28, 42, 5, 2, FUR_L)
    # 放下的左臂
    a.rr(9, 28, 7, 11, 3, INK)
    a.r(11, 30, 3, 7, FUR)
    # 头
    draw_cat_head(a, 10, 1, blink=blink)
    return a


# ---------------------------------------------------------------- 猫头像
def cat_avatar(blink=False):
    a = Art(24, 24)
    a.poly([(1, 8), (5, 1), (10, 6)], INK)
    a.poly([(22, 8), (18, 1), (13, 6)], INK)
    a.rr(1, 4, 22, 19, 4, INK)
    a.rr(3, 6, 18, 15, 3, FUR)
    a.poly([(3, 6), (5, 3), (8, 6)], ORANGE_L)
    a.poly([(20, 6), (18, 3), (15, 6)], ORANGE_L)
    a.r(4, 6, 1, 1, PINK)
    a.r(18, 6, 1, 1, PINK)
    a.r(9, 6, 1, 2, FUR_D)
    a.r(11, 6, 2, 3, FUR_D)
    a.r(14, 6, 1, 2, FUR_D)
    if blink:
        a.r(6, 13, 3, 1, INK)
        a.r(14, 13, 3, 1, INK)
    else:
        a.r(6, 11, 3, 4, INK)
        a.r(14, 11, 3, 4, INK)
        a.r(6, 11, 1, 2, WHITE)
        a.r(14, 11, 1, 2, WHITE)
    a.r(4, 15, 2, 1, PINK)
    a.r(17, 15, 2, 1, PINK)
    a.r(11, 15, 2, 1, PINK_D)
    a.p(10, 17, INK)
    a.p(11, 18, INK)
    a.p(12, 17, INK)
    return a


# ---------------------------------------------------------------- 松树
def pine_tree():
    a = Art(40, 40)
    a.r(9, 36, 22, 2, C("241C33", 56))
    # 树干
    a.r(16, 28, 8, 10, INK)
    a.r(18, 29, 4, 8, BROWN)
    a.r(18, 29, 1, 8, BROWN_L)
    # 底层
    a.poly([(20, 16), (1, 35), (39, 35)], INK)
    a.poly([(20, 21), (5, 34), (35, 34)], GREEN_D)
    a.poly([(20, 21), (9, 33), (23, 33)], GREEN)
    a.r(8, 32, 6, 1, GREEN_L)
    a.r(11, 30, 3, 1, GREEN_L)
    # 中层
    a.poly([(20, 8), (4, 26), (36, 26)], INK)
    a.poly([(20, 12), (7, 25), (33, 25)], GREEN_D)
    a.poly([(20, 12), (10, 24), (22, 24)], GREEN)
    a.r(10, 23, 5, 1, GREEN_L)
    a.r(12, 21, 3, 1, GREEN_L)
    # 顶层
    a.poly([(20, 0), (9, 15), (31, 15)], INK)
    a.poly([(20, 4), (11, 14), (29, 14)], GREEN_D)
    a.poly([(20, 4), (14, 13), (21, 13)], GREEN)
    a.r(14, 12, 4, 1, GREEN_L)
    # 小装饰果子
    a.r(14, 27, 2, 2, AMBER)
    a.r(25, 29, 2, 2, ORANGE)
    a.r(23, 16, 2, 2, AMBER)
    return a


# ---------------------------------------------------------------- 账本
def ledger_book():
    a = Art(40, 40)
    a.r(8, 37, 26, 2, C("241C33", 56))
    # 书脊阴影
    a.r(7, 5, 27, 33, INK)
    a.r(9, 7, 23, 22, ORANGE)
    a.r(9, 7, 4, 22, ORANGE_D)
    a.r(9, 7, 23, 1, ORANGE_L)
    # 封面标签
    a.r(15, 11, 14, 10, INK)
    a.r(16, 12, 12, 8, CREAM)
    a.r(18, 14, 8, 1, INK)
    a.r(18, 16, 6, 1, INK)
    a.r(18, 18, 4, 1, ORANGE)
    # 书页切口
    a.r(9, 29, 23, 6, CREAM)
    a.r(11, 31, 19, 1, GRAY_L)
    a.r(11, 33, 15, 1, GRAY_L)
    a.r(9, 29, 1, 6, GRAY_L)
    # 底部封面边
    a.r(9, 35, 23, 2, ORANGE_D)
    # 书签带
    a.r(24, 28, 7, 12, INK)
    a.r(25, 29, 5, 10, RED)
    a.r(25, 29, 1, 10, RED_L)
    a.p(27, 38, T)
    a.p(28, 38, T)
    # 小金币装饰（封面右下角）
    a.r(24, 20, 5, 5, INK)
    a.r(25, 21, 3, 3, AMBER)
    a.p(25, 21, YELLOW)
    return a


# ---------------------------------------------------------------- 拉面碗
def ramen_bowl():
    a = Art(40, 40)
    a.r(7, 36, 26, 2, C("241C33", 56))
    # 热气
    for x, ys in ((11, [7, 6, 5, 4, 3]), (18, [8, 7, 6, 5, 4, 3, 2]), (26, [7, 6, 5, 4, 3, 2])):
        for i, y in enumerate(ys):
            a.p(x + (1 if i % 2 else 0), y, SKY_L)
            a.p(x + (1 if i % 2 else 0) + 1, y, C("D6ECF5"))
    # 面条与配菜（堆在碗口上方）
    a.r(9, 12, 22, 3, YELLOW_D)
    a.r(9, 11, 22, 2, YELLOW)
    for x in range(10, 30, 4):
        a.r(x, 9, 3, 2, YELLOW)
        a.p(x + 1, 8, YELLOW_D)
        a.r(x, 12, 3, 1, YELLOW_D)
    # 溏心蛋
    a.rr(24, 7, 8, 6, 2, INK)
    a.rr(25, 8, 6, 4, 1, WHITE)
    a.r(27, 9, 3, 3, ORANGE)
    a.p(27, 9, AMBER)
    # 鱼板
    a.rr(16, 8, 6, 5, 2, INK)
    a.rr(17, 9, 4, 3, 1, CREAM)
    a.p(18, 10, PINK)
    a.p(19, 10, PINK)
    # 葱花
    a.r(9, 8, 2, 2, GREEN_L)
    a.r(12, 7, 2, 2, GREEN)
    a.r(21, 7, 2, 2, GREEN_L)
    # 筷子
    a.line(36, 1, 22, 10, INK, 2)
    a.line(35, 1, 21, 10, BROWN, 1)
    a.line(37, 4, 24, 12, INK, 2)
    a.line(36, 4, 23, 12, BROWN_L, 1)
    # 碗
    a.poly([(3, 14), (36, 14), (32, 35), (7, 35)], INK)
    a.r(4, 13, 33, 4, INK)
    a.poly([(6, 17), (34, 17), (30, 33), (9, 33)], RED)
    a.r(6, 15, 29, 2, RED_L)
    a.poly([(6, 17), (11, 17), (12, 30), (9, 33)], RED_D)
    a.r(8, 33, 22, 2, RED_D)
    # 碗身高光与花纹
    a.r(8, 19, 2, 8, RED_L)
    # 鱼板花纹
    a.rr(20, 20, 9, 9, 4, CREAM)
    a.p(24, 22, PINK_D)
    a.r(23, 23, 3, 1, PINK)
    a.p(23, 24, PINK_D)
    a.p(25, 24, PINK_D)
    a.r(24, 25, 1, 2, PINK_D)
    # 碗底
    a.r(13, 35, 14, 2, INK)
    a.r(15, 35, 10, 1, RED_D)
    return a


# ---------------------------------------------------------------- 工具箱
def toolbox():
    a = Art(40, 40)
    a.r(8, 36, 24, 2, C("241C33", 56))
    # 提手
    a.rr(12, 3, 16, 10, 4, INK)
    a.rr(15, 6, 10, 7, 2, T)
    a.r(12, 9, 4, 2, INK)
    a.r(24, 9, 4, 2, INK)
    # 箱体
    a.rr(4, 11, 32, 25, 3, INK)
    a.rr(6, 13, 28, 21, 2, ORANGE)
    a.r(7, 14, 26, 3, ORANGE_L)
    # 箱盖分缝
    a.r(6, 20, 28, 2, INK)
    a.r(8, 21, 24, 1, ORANGE_D)
    # 锁扣
    a.r(15, 17, 10, 8, INK)
    a.r(17, 19, 6, 4, AMBER)
    a.r(19, 20, 2, 3, INK)
    # 底部加深
    a.r(6, 32, 28, 2, ORANGE_D)
    a.r(8, 15, 2, 4, CREAM)
    # 小铆钉
    a.p(9, 24, CREAM)
    a.p(30, 24, CREAM)
    return a


# ---------------------------------------------------------------- 终端窗口
def terminal_window():
    a = Art(40, 40)
    a.r(8, 36, 24, 2, C("241C33", 56))
    a.rr(2, 4, 36, 32, 3, INK)
    a.r(4, 6, 32, 28, DARK_SCREEN)
    # 标题栏
    a.r(4, 6, 32, 8, INK)
    a.r(4, 13, 32, 1, GRAY_D)
    a.r(7, 9, 2, 2, ORANGE)
    a.r(10, 9, 2, 2, AMBER)
    a.r(13, 9, 2, 2, MINT)
    # 标题栏占位小块
    a.r(19, 9, 12, 2, GRAY_D)
    # 提示符 >
    a.r(8, 18, 2, 2, MINT)
    a.r(10, 20, 2, 2, MINT)
    a.r(8, 22, 2, 2, MINT)
    # 光标下划线
    a.r(15, 24, 8, 2, ORANGE)
    # 输出行
    a.r(8, 28, 18, 1, GRAY)
    a.r(8, 30, 12, 1, GRAY_D)
    # 外框高光
    a.r(3, 5, 34, 1, GRAY_D)
    return a


# ---------------------------------------------------------------- 云 + 闪电
def cloud_plug():
    a = Art(40, 40)
    a.r(7, 36, 26, 2, C("241C33", 56))
    # 云轮廓（三段圆角矩形并集）
    a.rr(2, 18, 34, 16, 8, INK)
    a.rr(8, 10, 20, 16, 8, INK)
    a.rr(21, 14, 16, 14, 7, INK)
    a.r(4, 28, 34, 6, INK)
    # 内部填充
    a.rr(4, 20, 30, 12, 6, SKY_L)
    a.rr(10, 12, 16, 14, 6, SKY_L)
    a.rr(23, 16, 12, 12, 5, SKY_L)
    a.r(6, 28, 26, 4, SKY_L)
    # 底部阴影
    a.r(5, 29, 28, 2, SKY)
    a.r(8, 16, 6, 2, WHITE)
    # 闪电（橙）
    a.poly([(21, 13), (15, 23), (19, 23), (17, 31), (25, 20), (21, 20), (24, 13)], ORANGE_D)
    a.poly([(20, 14), (16, 21), (20, 21), (18, 28), (24, 21), (20, 21), (23, 14)], ORANGE)
    # 小信号点
    a.r(5, 33, 2, 1, GRAY)
    a.r(33, 33, 2, 1, GRAY)
    return a


# ---------------------------------------------------------------- 拉面店场景（88x64）
def ramen_shop_cat():
    a = Art(88, 64)
    # 地面投影
    a.r(4, 61, 80, 2, C("241C33", 48))
    # 建筑墙体
    a.rr(11, 19, 66, 42, 2, INK)
    a.r(13, 21, 62, 38, WALL)
    # 室内暖光开口
    a.r(17, 24, 54, 32, INTERIOR)
    a.r(17, 24, 54, 2, C("F2C877"))
    # ===== 遮阳棚 =====
    a.r(5, 8, 78, 14, INK)
    stripe_cols = [ORANGE, CREAM]
    sx = 6
    for i in range(10):
        col = stripe_cols[i % 2]
        a.r(sx, 9, 8, 11, col)
        if col == ORANGE:
            a.r(sx, 9, 8, 2, ORANGE_L)
        sx += 8
    # 下摆扇贝边
    for i in range(10):
        x = 6 + i * 8
        col = stripe_cols[i % 2]
        a.r(x + 1, 19, 6, 1, col)
        a.p(x, 19, INK)
        a.p(x + 7, 19, INK)
    # 棚顶招牌
    a.rr(30, 1, 28, 9, 2, INK)
    a.r(32, 3, 24, 5, AMBER)
    a.r(34, 5, 4, 1, ORANGE_D)
    a.r(40, 5, 4, 1, ORANGE_D)
    a.r(46, 5, 4, 1, ORANGE_D)
    a.r(51, 4, 2, 3, ORANGE_D)
    # ===== 暖帘（短帘，位于猫头上方）=====
    for i, x in enumerate((24, 39, 54)):
        a.r(x, 21, 14, 7, INK)
        a.r(x + 1, 22, 12, 5, ORANGE_D)
        a.r(x + 1, 22, 12, 1, ORANGE)
        if i == 1:
            a.r(x + 5, 23, 4, 3, CREAM)
            a.r(x + 6, 24, 2, 1, ORANGE_D)
        else:
            a.r(x + 3, 24, 8, 1, CREAM)
    # ===== 后厨里的猫主厨 =====
    # 身体（围裙）
    a.rr(32, 40, 24, 12, 4, INK)
    a.r(34, 42, 20, 10, CREAM)
    a.r(36, 43, 16, 2, GRAY_L)
    # 头部（厨师头巾）
    draw_cat_head(a, 30, 26, blink=False, bandana=True)
    # ===== 吧台 / 柜台 =====
    a.r(14, 47, 60, 4, INK)
    a.r(15, 48, 58, 2, WOOD_L)
    a.r(15, 51, 58, 8, WOOD)
    for x in range(21, 72, 10):
        a.r(x, 52, 1, 6, WOOD_D)
    a.r(15, 57, 58, 2, WOOD_D)
    # 热气（碗上方）
    for x, ys in ((59, [40, 39, 38, 37, 36, 35]), (64, [41, 40, 39, 38, 37, 36])):
        for i, y in enumerate(ys):
            col = WHITE if i % 2 == 0 else SKY_L
            a.p(x + (1 if i % 2 else 0), y, col)
    # 台上一碗拉面（放在猫右前方）
    a.r(52, 45, 19, 3, INK)
    a.poly([(52, 47), (71, 47), (67, 53), (56, 53)], INK)
    a.r(54, 46, 15, 1, RED_L)
    a.poly([(54, 48), (69, 48), (66, 51), (57, 51)], RED)
    a.r(57, 51, 9, 1, RED_D)
    a.r(55, 44, 13, 2, YELLOW)
    a.r(56, 43, 3, 2, YELLOW_D)
    a.r(62, 43, 3, 2, YELLOW)
    a.rr(64, 42, 5, 4, 1, INK)
    a.r(65, 43, 3, 2, CREAM)
    a.p(66, 43, ORANGE)
    a.r(58, 43, 3, 2, CREAM)
    a.p(59, 43, PINK_D)
    # ===== 两侧灯笼 =====
    for lx in (2, 77):
        a.r(lx + 4, 4, 1, 7, GRAY_D)
        a.rr(lx, 10, 10, 12, 4, INK)
        a.rr(lx + 2, 12, 6, 8, 3, LANTERN)
        a.r(lx + 3, 13, 2, 5, LANTERN_D)
        a.r(lx + 4, 20, 2, 1, LANTERN)
        a.r(lx + 2, 9, 6, 2, INK)
        a.r(lx + 3, 9, 4, 1, AMBER)
        a.r(lx + 2, 22, 6, 2, INK)
        a.r(lx + 4, 24, 2, 2, ORANGE)
    # 门前地砖
    a.r(10, 58, 68, 2, GRAY_L)
    a.r(10, 58, 68, 1, WHITE)
    a.r(10, 60, 68, 1, INK)
    return a


# ---------------------------------------------------------------- 占位图
def placeholder():
    a = Art(40, 40)
    a.rr(2, 2, 36, 36, 3, INK)
    a.r(4, 4, 32, 32, PAPER)
    # 虚线内框
    for x in range(6, 34, 4):
        a.r(x, 5, 2, 1, INK)
        a.r(x, 34, 2, 1, INK)
    for y in range(8, 34, 4):
        a.r(5, y, 1, 2, INK)
        a.r(34, y, 1, 2, INK)
    # 问号
    q = [
        "..XXXX..",
        ".XXXXXX.",
        ".XX..XX.",
        ".....XX.",
        "....XX..",
        "...XX...",
        "...XX...",
        "........",
        "...XX...",
        "...XX...",
    ]
    for j, row in enumerate(q):
        for i, ch in enumerate(row):
            if ch == "X":
                a.p(16 + i, 11 + j, ORANGE_D if j > 6 else ORANGE)
    return a


def main():
    os.makedirs(SPRITE_DIR, exist_ok=True)
    os.makedirs(PUBLIC_ASSETS, exist_ok=True)

    entries = {}

    def reg(icon_id, art, blink_art=None, tags=None, note=""):
        art.save(icon_id)
        entry = {"file": f"sprites/{icon_id}.png", "w": art.w, "h": art.h}
        if tags:
            entry["tags"] = tags
        if note:
            entry["note"] = note
        if blink_art is not None:
            blink_art.save(icon_id + "_blink")
            entry["blink"] = f"sprites/{icon_id}_blink.png"
        entries[icon_id] = entry

    reg("cat_laptop", cat_laptop(False), cat_laptop(True), ["mascot"], "抱着笔记本的像素猫")
    reg("cat_wave", cat_wave(False), cat_wave(True), ["mascot"], "挥手的像素猫")
    reg("cat_avatar", cat_avatar(False), cat_avatar(True), ["mascot", "ui"], "顶栏小猫头像")
    reg("pine_tree", pine_tree(), None, ["icon"], "松树 / 任务森林")
    reg("ledger_book", ledger_book(), None, ["icon"], "账本 / 复式记账")
    reg("ramen_bowl", ramen_bowl(), None, ["icon", "item"], "拉面碗")
    reg("toolbox", toolbox(), None, ["icon"], "工具箱 / 工具清单")
    reg("terminal_window", terminal_window(), None, ["icon"], "终端窗口 / CLI")
    reg("cloud_plug", cloud_plug(), None, ["icon"], "云 + 闪电 / API 接入")
    reg("ramen_shop_cat", ramen_shop_cat(), None, ["scene"], "拉面店与厨师猫场景")
    ph = placeholder()
    ph.save("_placeholder")
    entries["_placeholder"] = {"file": "sprites/_placeholder.png", "w": ph.w, "h": ph.h, "tags": ["placeholder"]}

    manifest = {
        "version": 1,
        "style": "pixel_grid_orange",
        "scaleHint": "渲染端按整数倍最近邻放大（image-rendering: pixelated），请勿使用非整数缩放",
        "assets": entries,
    }
    with open(os.path.join(ROOT, "assets", "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    # 同步到 public/assets 供 Remotion staticFile 使用
    dst_sprites = os.path.join(PUBLIC_ASSETS, "sprites")
    os.makedirs(dst_sprites, exist_ok=True)
    for fn in os.listdir(SPRITE_DIR):
        if fn.endswith(".png"):
            shutil.copy2(os.path.join(SPRITE_DIR, fn), os.path.join(dst_sprites, fn))
    shutil.copy2(os.path.join(ROOT, "assets", "manifest.json"), os.path.join(PUBLIC_ASSETS, "manifest.json"))

    # 额外输出一张放大 6 倍的预览图，方便人工检查
    preview_dir = os.path.join(ROOT, "build")
    os.makedirs(preview_dir, exist_ok=True)
    ids = [k for k in entries if k != "_placeholder"] + ["_placeholder"]
    cols = 5
    cell = 124
    rows = (len(ids) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * cell, rows * cell), (246, 236, 213, 255))
    for i, k in enumerate(ids):
        im = Image.open(os.path.join(SPRITE_DIR, k + ".png")).convert("RGBA")
        im = im.resize((im.width * 2, im.height * 2), Image.NEAREST)
        x = (i % cols) * cell + (cell - im.width) // 2
        y = (i // cols) * cell + (cell - im.height) // 2
        sheet.alpha_composite(im, (x, y))
    sheet.save(os.path.join(preview_dir, "assets_preview.png"))
    print(f"[assets] {len(ids)} sprites written to assets/sprites and public/assets/sprites")


if __name__ == "__main__":
    main()
