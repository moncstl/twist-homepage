#!/usr/bin/env python3
"""호환 래퍼 -> 비틀_DP_01_깃허브_자동_0원파이썬_평일18시30분_홈페이지발행검증.py"""
import importlib.util, pathlib, runpy, sys
_TARGET = pathlib.Path(__file__).with_name("비틀_DP_01_깃허브_자동_0원파이썬_평일18시30분_홈페이지발행검증.py")
if __name__ == "__main__":
    runpy.run_path(str(_TARGET), run_name="__main__")
else:
    _spec = importlib.util.spec_from_file_location(__name__, _TARGET)
    _mod = importlib.util.module_from_spec(_spec)
    sys.modules[__name__] = _mod
    _spec.loader.exec_module(_mod)
