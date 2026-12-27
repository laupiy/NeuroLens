"""Sistem pakar: forward chaining dengan certainty factor (CF).

Nilai CF aturan adalah nilai AWAL dan wajib divalidasi pakar atau literatur sebelum dipakai di laporan.
"""

# kode: (pertanyaan, kelas YOLOv8 yang membuktikannya). Kode V hanya berasal dari foto.
SYMPTOMS = {
    "V01": ("Anomali warna pada foto", "color_anomaly"),
    "G01": ("Bercak cokelat atau hitam yang mengering pada daun", None),
    "G02": ("Bercak jingga kemerahan seperti beludru", None),
    "G03": ("Gumpalan atau lapisan putih seperti tepung", None),
    "G04": ("Daun berlubang atau tepinya tergigit", "chewing_damage"),
    "G05": ("Lapisan hitam seperti jelaga yang menutupi daun", None),
    "G06": ("Bercak melebar atau ujung daun mati", None),
    "G07": ("Ada semut atau cairan lengket di daun", None),
    "G08": ("Daun menguning, keriting, atau mengering", None),
    "G09": ("Terlihat ulat atau kotorannya", None),
}

# (kode aturan, premis (AND), kesimpulan, CF pakar). F01 adalah fakta antara.
RULES = [
    ("R01", ["G03"], "F01", 0.8),
    ("R02", ["G07"], "F01", 0.4),
    ("R03", ["G01"], "P01", 0.5),
    ("R04", ["G01", "G06"], "P01", 0.7),
    ("R05", ["G02"], "P02", 0.8),
    ("R06", ["G03"], "P03", 0.7),
    ("R07", ["F01", "G08"], "P03", 0.6),
    ("R08", ["G04"], "P04", 0.5),
    ("R09", ["G04", "G09"], "P04", 0.8),
    ("R10", ["G05"], "P05", 0.6),
    ("R11", ["G05", "F01"], "P05", 0.8),
    ("R12", ["V01", "G01"], "P01", 0.4),
    ("R13", ["V01", "G02"], "P02", 0.4),
]

CONCLUSIONS = {
    "P01": ("Antraknosa (Colletotrichum sp.)", "Pangkas dan musnahkan daun sakit, kurangi kelembapan tajuk."),
    "P02": ("Karat merah (Cephaleuros sp.)", "Buang daun terserang, perbaiki sirkulasi udara dan kesuburan tanaman."),
    "P03": ("Hama kutu putih", "Buang bagian terserang, semprot air atau sabun hortikultura, kendalikan semut."),
    "P04": ("Hama ulat pemakan daun", "Ambil ulat secara manual, periksa rutin, pertahankan musuh alami."),
    "P05": ("Embun jelaga", "Kendalikan kutu penghasil cairan manis, lalu bersihkan lapisan hitam."),
}


def diagnose(facts: dict[str, float]) -> list[dict]:
    """facts: kode gejala -> CF keyakinan (0-1). Aturan dijalankan sampai tidak ada fakta baru."""
    known = dict(facts)
    used: dict[str, list[str]] = {}
    pending = list(RULES)
    while True:
        # Aturan bisa dipakai bila premisnya ada dan tidak ada aturan tertunda yang masih menghasilkan premis itu.
        waiting = {goal for _, premises, goal, _ in pending if all(p in known for p in premises)}
        ready = [r for r in pending if all(p in known and p not in waiting for p in r[1])]
        if not ready:
            break
        for rule in ready:
            code, premises, goal, expert_cf = rule
            cf = expert_cf * min(known[p] for p in premises)
            old = known.get(goal, 0.0)
            known[goal] = old + cf * (1 - old)
            used.setdefault(goal, []).append(code)
            pending.remove(rule)

    def trail(goal):
        rules = []
        for code, premises, target, _ in RULES:
            if target == goal and code in used.get(goal, []):
                for premise in premises:
                    rules += trail(premise)
                rules.append(f"{code}: JIKA {' DAN '.join(premises)} MAKA {target}")
        return list(dict.fromkeys(rules))

    results = [
        {"code": c, "name": name, "advice": advice, "cf": round(known[c], 4), "rules": trail(c)}
        for c, (name, advice) in CONCLUSIONS.items()
        if c in known
    ]
    return sorted(results, key=lambda r: r["cf"], reverse=True)
