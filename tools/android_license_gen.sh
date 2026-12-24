#!/bin/sh
# 安卓一机一码授权码生成脚本（可在手机 Termux 的 sh 中直接运行）
# 用法:
#   sh android_license_gen.sh <设备码(Android ID)> [更多设备码...]
# 示例:
#   sh android_license_gen.sh e19f110b294f4c67
# 依赖: openssl（Termux: pkg install openssl），无 openssl 时尝试 python3

SECRET="605f799b3a6be4faabec52c72d4e8960e1ae30565d6fd933ec2f996adecac223"
SIGN_PREFIX="fgc-android-v1|"

normalize_id() {
    printf '%s' "$1" | tr 'A-Z' 'a-z' | tr -cd 'a-z0-9'
}

hmac_hex() {
    msg="$1"
    if command -v openssl >/dev/null 2>&1; then
        out=$(printf '%s' "$msg" | openssl dgst -sha256 -hmac "$SECRET" 2>/dev/null)
        hex=$(printf '%s' "$out" | sed 's/^.*= *//' | tr 'A-F' 'a-f')
        if [ "${#hex}" -ge 64 ]; then
            printf '%s' "$hex"
            return 0
        fi
    fi
    if command -v python3 >/dev/null 2>&1; then
        python3 -c 'import hashlib, hmac, sys; print(hmac.new(sys.argv[1].encode(), sys.argv[2].encode(), hashlib.sha256).hexdigest())' "$SECRET" "$msg"
        return $?
    fi
    echo "缺少 openssl 或 python3，请先安装: pkg install openssl" >&2
    return 1
}

format_code() {
    printf '%s' "$1" | cut -c1-16 | tr 'a-f' 'A-F' | sed 's/\(....\)\(....\)\(....\)\(....\)/\1-\2-\3-\4/'
}

if [ $# -lt 1 ]; then
    echo "用法: sh $0 <设备码(Android ID)> [更多设备码...]" >&2
    exit 2
fi

for raw in "$@"; do
    id=$(normalize_id "$raw")
    if [ -z "$id" ]; then
        echo "无效设备码，已跳过: $raw" >&2
        continue
    fi
    digest=$(hmac_hex "${SIGN_PREFIX}${id}") || exit 1
    if [ "${#digest}" -lt 64 ]; then
        echo "授权码计算失败" >&2
        exit 1
    fi
    echo "设备码: $id"
    echo "授权码: $(format_code "$digest")"
    echo
done
