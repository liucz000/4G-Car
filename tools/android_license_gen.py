#!/usr/bin/env python3
"""Generate an Android one-device-one-code authorization code.

Usage:
    python3 tools/android_license_gen.py <设备码(IMEI 或 Android ID)>
"""

import hashlib
import hmac
import re
import sys

LICENSE_SECRET = b"605f799b3a6be4faabec52c72d4e8960e1ae30565d6fd933ec2f996adecac223"
SIGN_PREFIX = "fgc-android-v1|"


def normalize_device_id(value: str) -> str:
    return re.sub(r"[^0-9a-z]", "", str(value).strip().lower())


def generate_authorization_code(device_id: str) -> str:
    normalized = normalize_device_id(device_id)
    if not normalized:
        raise ValueError("设备码不能为空")
    digest = hmac.new(
        LICENSE_SECRET,
        (SIGN_PREFIX + normalized).encode("utf-8"),
        hashlib.sha256,
    ).hexdigest().upper()
    raw_code = digest[:16]
    return "-".join(raw_code[i:i + 4] for i in range(0, 16, 4))


def main() -> int:
    if len(sys.argv) != 2:
        print("用法: python3 tools/android_license_gen.py <设备码(IMEI或Android ID)>")
        return 2
    device_id = sys.argv[1].strip()
    try:
        code = generate_authorization_code(device_id)
    except ValueError as exc:
        print(str(exc))
        return 1
    print("设备码:", device_id)
    print("授权码:", code)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
