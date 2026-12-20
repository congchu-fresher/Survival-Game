import re, os
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))

def parse_tsx(path, firstgid=1):
    xml=open(path,encoding="utf-8").read()
    out={}
    for m in re.finditer(r'<tile id="(\d+)">\s*<animation>(.*?)</animation>', xml, re.S):
        base=int(m.group(1))+firstgid
        frames=[(int(f)+firstgid, int(d)) for f,d in re.findall(r'<frame tileid="(\d+)" duration="(\d+)"', m.group(2))]
        if frames: out[base]=frames
    return out

main=parse_tsx(os.path.join(root,"assets","Tiled","Tile.tsx"), 1)
anim32=parse_tsx(os.path.join(root,"assets","Tiled","Tiled_animation_32px.tsx"), 1210)

def js_table(name, table, note):
    lines=[f"/** {note} */", f"const {name} = {{"]
    for k in sorted(table):
        fr=", ".join("[%d, %d]" % f for f in table[k])
        lines.append(f"    {k}: [{fr}],")
    lines.append("};")
    return "\n".join(lines)

body=[]
body.append("""/**
 * Island Adventure - Du lieu tile lay tu bo Tiled (tu dong sinh)
 * ------------------------------------------------------------------
 * Sinh boi tools/gen_tile_data.py tu:
 *   assets/Tiled/Tile.tsx                  (tileset 16px, 29 tile co animation)
 *   assets/Tiled/Tiled_animation_32px.tsx  (tileset 32px: ruong / bep / duoc)
 *
 * Moi entry: gid -> [[frameGid, durationMs], ...]
 * Cac tile dong nay chinh la "bo animation bo nuoc" da chia san theo tung
 * truong hop bo nuoc (foam song + da giua nuoc) va vong xoay 4 frame.
 */""")
body.append(js_table("TILE_ANIMATIONS", main, "Tile 16x16 co animation (bo nuoc / song / da)"))
body.append("")
body.append(js_table("TILE_ANIMATIONS_32", anim32, "Tile 32x32: 0-3 ruong mo, 5-9 bep lua, 10-14 duoc/den"))
body.append("")
body.append("""/** GID bat dau cua tileset animation 32px (firstgid trong Tiled_map.tmx) */
const ANIM32_FIRSTGID = 1210;

if (typeof window !== 'undefined') {
    window.TILE_ANIMATIONS = TILE_ANIMATIONS;
    window.TILE_ANIMATIONS_32 = TILE_ANIMATIONS_32;
}
""")
out = os.path.join(root, "src", "data", "tile_anims.js")
open(out,"w",encoding="utf-8").write("\n".join(body))
print("wrote", out)
print("main animated:", len(main), " anim32:", len(anim32))
print("sample:", list(main.items())[:2])
