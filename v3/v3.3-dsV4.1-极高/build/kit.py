# -*- coding: utf-8 -*-
"""节点写作工具：用短函数写剧本块，避免大段 dict 噪音。"""


def nar(s):
    return {"t": "nar", "text": s}


def inner(s):
    return {"t": "inner", "text": s}


def line(who, label, s, voice=None, emo=None):
    d = {"t": "line", "who": who, "label": label, "text": s}
    if voice:
        d["voice"] = voice
    if emo:
        d["emo"] = emo
    return d


def ev(s):
    return {"t": "event", "text": s}


def sub(s):
    return {"t": "sub", "text": s}


def C(text, to, tag=None, fx=None, out=None, if_=None, ifnot=None):
    d = {"text": text, "to": to}
    if tag:
        d["tag"] = tag
    if fx:
        d["fx"] = fx
    if out:
        d["out"] = out
    if if_:
        d["if"] = if_
    if ifnot:
        d["ifnot"] = ifnot
    return d


def cast(id_, side="right", expr="calm", cls=None):
    d = {"id": id_, "side": side, "expr": expr}
    if cls:
        d["cls"] = cls
    return d


def N(ch, title, scene, mood, casts, blocks, choices=None, nxt=None, ref=None):
    d = {
        "ch": ch,
        "title": title,
        "scene": scene,
        "mood": mood,
        "cast": casts or [],
        "blocks": blocks,
        "ref": ref,
    }
    if choices:
        d["choices"] = choices
    if nxt:
        d["next"] = nxt
    return d