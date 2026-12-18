"""Repair missing tokenizer metadata in the Fable-5-Coder GGUF conversion.

The Rumiii/Qwen4-35B-A3B-Fable-5-Coder-GGUF Q2_K file ships the same 248320-token
Qwen4 vocabulary and token_type table as stock, but is missing tokenizer.ggml.merges,
tokenizer.chat_template, add_bos/eos, padding_token_id, and uses pre='qwen35' and a
wrong eos_token_id. llama.cpp therefore fails with "cannot find tokenizer merges".

This tool copies the matching tokenizer metadata from a donor (stock Qwen4 GGUF),
rebuilds the metadata header, and stream-copies the tensor payload unchanged.
The output is a new file; the source is never modified.
"""
import argparse
import struct
import sys
from pathlib import Path

T_U8, T_I8, T_U16, T_I16, T_U32, T_I32, T_F32, T_BOOL, T_STR, T_ARR, T_U64, T_I64, T_F64 = range(13)
SCALAR_SIZE = {T_U8: 1, T_I8: 1, T_U16: 2, T_I16: 2, T_U32: 4, T_I32: 4, T_F32: 4, T_BOOL: 1,
               T_U64: 8, T_I64: 8, T_F64: 8}
DONOR_KEYS = [
    "tokenizer.ggml.merges",
    "tokenizer.chat_template",
    "tokenizer.ggml.pre",
    "tokenizer.ggml.add_bos_token",
    "tokenizer.ggml.add_eos_token",
    "tokenizer.ggml.padding_token_id",
    "tokenizer.ggml.eos_token_id",
]
DROP_KEYS = ["tokenizer.ggml.bos_token_id"]


def skip_value(data, off, vtype):
    if vtype == T_STR:
        n = struct.unpack_from("<Q", data, off)[0]
        return off + 8 + n
    if vtype == T_ARR:
        atype = struct.unpack_from("<I", data, off)[0]
        count = struct.unpack_from("<Q", data, off + 4)[0]
        off += 12
        if atype == T_STR:
            for _ in range(count):
                n = struct.unpack_from("<Q", data, off)[0]
                off += 8 + n
            return off
        return off + SCALAR_SIZE[atype] * count
    return off + SCALAR_SIZE[vtype]


def read_kv(data, off):
    klen = struct.unpack_from("<Q", data, off)[0]
    start = off
    off += 8
    key = data[off:off + klen].decode("utf-8")
    off += klen
    vtype = struct.unpack_from("<I", data, off)[0]
    vend = skip_value(data, off + 4, vtype)
    return key, data[start:vend], vend


def parse_header(path):
    with open(path, "rb") as f:
        data = f.read(256 * 1024 * 1024)
    if data[:4] != b"GGUF":
        raise SystemExit(f"{path}: not GGUF")
    version = struct.unpack_from("<I", data, 4)[0]
    ntensors = struct.unpack_from("<Q", data, 8)[0]
    nkv = struct.unpack_from("<Q", data, 16)[0]
    off = 24
    kvs = []
    for _ in range(nkv):
        key, raw, off = read_kv(data, off)
        kvs.append((key, raw))
    tensor_start = off
    alignment = 32
    for key, raw in kvs:
        if key == "general.alignment":
            vidx = 8 + struct.unpack_from("<Q", raw, 0)[0]
            vtype = struct.unpack_from("<I", raw, vidx)[0]
            if vtype in (T_U32, T_I32):
                alignment = struct.unpack_from("<I", raw, vidx + 4)[0]
    # walk tensor info records
    for _ in range(ntensors):
        nlen = struct.unpack_from("<Q", data, off)[0]
        off += 8 + nlen
        nd = struct.unpack_from("<I", data, off)[0]
        off += 4 + 8 * nd + 4 + 8
    tensor_end = off
    data_start = (tensor_end + alignment - 1) // alignment * alignment
    return {
        "version": version, "ntensors": ntensors, "kvs": kvs,
        "tensor_bytes": data[tensor_start:tensor_end],
        "data_start": data_start, "alignment": alignment,
    }


def kv_value_type_offset(raw):
    klen = struct.unpack_from("<Q", raw, 0)[0]
    return 8 + klen


def kv_value_to_int(raw, signed=False):
    vo = kv_value_type_offset(raw) + 4
    if signed:
        return struct.unpack_from("<i" if len(raw) - vo == 4 else "<q", raw, vo)[0]
    return struct.unpack_from("<I" if len(raw) - vo == 4 else "<Q", raw, vo)[0]


def kv_string(raw):
    vo = kv_value_type_offset(raw)
    n = struct.unpack_from("<Q", raw, vo + 4)[0]
    return raw[vo + 12:vo + 12 + n].decode("utf-8")


def make_int_kv(key, value, bits=32, signed=False):
    kb = key.encode("utf-8")
    out = struct.pack("<Q", len(kb)) + kb
    out += struct.pack("<I", T_I32 if (signed and bits == 32) else T_U32 if bits == 32 else T_I64 if signed else T_U64)
    out += struct.pack("<i" if (signed and bits == 32) else "<I" if bits == 32 else "<q" if signed else "<Q", value)
    return out


def make_bool_kv(key, value):
    kb = key.encode("utf-8")
    return struct.pack("<Q", len(kb)) + kb + struct.pack("<I", T_BOOL) + struct.pack("<?", value)


def make_string_kv(key, text):
    kb = key.encode("utf-8")
    tb = text.encode("utf-8")
    return struct.pack("<Q", len(kb)) + kb + struct.pack("<I", T_STR) + struct.pack("<Q", len(tb)) + tb


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("source")
    ap.add_argument("donor")
    ap.add_argument("output")
    args = ap.parse_args()

    src = parse_header(args.source)
    don = parse_header(args.donor)
    src_keys = [k for k, _ in src["kvs"]]
    for need in ("tokenizer.ggml.tokens", "tokenizer.ggml.token_type"):
        if need not in src_keys:
            raise SystemExit(f"source missing {need}")
    # Verification: vocabulary must match donor byte-for-byte.
    src_map = dict(src["kvs"])
    don_map = dict(don["kvs"])
    for k in ("tokenizer.ggml.tokens", "tokenizer.ggml.token_type"):
        if src_map[k] != don_map[k]:
            raise SystemExit(f"vocab mismatch on {k}; refusing to graft donor tokenizer")

    new_kvs = []
    for key, raw in src["kvs"]:
        if key in DROP_KEYS:
            print(f"drop   {key}")
            continue
        if key in DONOR_KEYS and key in don_map:
            if raw != don_map[key]:
                print(f"replace {key} ({len(raw)} -> {len(don_map[key])} bytes)")
            new_kvs.append((key, don_map[key]))
        else:
            new_kvs.append((key, raw))
    for key in DONOR_KEYS:
        if key not in dict(new_kvs) and key in don_map:
            print(f"add    {key} ({len(don_map[key])} bytes)")
            new_kvs.append((key, don_map[key]))

    # Keep eos explicit in case donor itself lacks it.
    if "tokenizer.ggml.bos_token_id" not in dict(new_kvs):
        pass

    header = bytearray()
    header += b"GGUF" + struct.pack("<IQQ", src["version"], src["ntensors"], len(new_kvs))
    for _, raw in new_kvs:
        header += raw
    header += src["tensor_bytes"]
    pad = (-len(header)) % src["alignment"]
    header += b"\x00" * pad

    src_size = Path(args.source).stat().st_size
    expected_src_data = src_size - src["data_start"]
    print(f"source data_start={src['data_start']} payload={expected_src_data / 1e9:.2f} GB; "
          f"new header data_start={len(header)} delta={len(header) - src['data_start']}")
    out = Path(args.output)
    if out.exists() and out.stat().st_size == len(header) + expected_src_data:
        print(f"{out} already exists with expected size; skipping")
        return
    tmp = out.with_suffix(out.suffix + ".tmp")
    with open(args.source, "rb") as fin, open(tmp, "wb") as fout:
        fout.write(header)
        fin.seek(src["data_start"])
        copied = 0
        while True:
            chunk = fin.read(64 * 1024 * 1024)
            if not chunk:
                break
            fout.write(chunk)
            copied += len(chunk)
            if copied % (2 * 1024 * 1024 * 1024) < len(chunk):
                print(f"  copied {copied / 1e9:.1f} GB", flush=True)
    if tmp.stat().st_size != len(header) + expected_src_data:
        raise SystemExit("size mismatch after copy")
    tmp.replace(out)
    print(f"wrote {out} ({out.stat().st_size} bytes)")
    print("patched tokenizer keys:", [k for k in dict(new_kvs) if k.startswith("tokenizer")])


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    main()
