# Kurzy v DovoTab (Správa stanic) a DovoApp

Pravidlo (správce, 21. 12. 2026), pro každý měsíc, do kterého kurz zasahuje:

- **N** = dny Po–Pá kurzu v měsíci **bez svátků**, **S** = služby osoby (podle plánu směny) ve dnech kurzu.
- **FPD = N × 7,5 h − S × 16 h** (plus = hodiny přebývají, mínus = chybí). Směna je vždy 16 h.
- **Svátek ve všední den kurzu = +7,5 h VZS** (k datu svátku, propadá datum + 3 měsíce, čerpání od nejstarších). Svátek o víkendu nic.
- **Sobota po kurzu končícím v pátek**: pokud na ni připadá služba, je to omluvená nepřítomnost bez hodin (v ZÁPIS K, nepočítá se do S). Neděle už je běžná.
- Délka kurzu libovolná (týdenní, třítýdenní…).
- **Ozdravný pobyt** (od 22. 12. 2026) se počítá stejně **kromě svátků**: od 2. 1. 2027 se svátek ve všední den počítá do N (7,5 h FPD) a VZS nevzniká; svátek o víkendu nic. V listu KURZY sloupec M Druh = „Ozdravný pobyt“; v ZÁPIS se zapíše OP, na kartě FPD „OP FPD“ („OP VZS“ se od 2. 1. 2027 nezapisuje).
- **Sport** (soustředění sportovního družstva, od 2. 1. 2027) se počítá úplně stejně jako kurz včetně svátků. V listu KURZY sloupec M Druh = „Sport“; v ZÁPIS se zapíše Sport, na kartě FPD „Sport FPD“ / „Sport VZS“. Jednotlivé ruční zápisy Sport v ZÁPIS zůstávají bez hodin.

## Kde se kurz zapisuje

- **Tabulka směny, list KURZY** (každý z 9 souborů směn): Jméno, Od, Do, Poznámka. Zrušení = zaškrtnout Zrušit (řádek nemazat). Sloupce G–L vyplňuje skript.
- **DovoApp**: Směna → Mimo směnu FPD → Kurz od–do. Aplikace jen přidá řádek do listu KURZY domovské směny osoby (nebo zaškrtne Zrušit) a pošle signál Správě stanic.

## Co udělá Správa stanic (`kurzyZpracuj_`)

Spouští se při úpravě listu KURZY (`smenaOnEdit`), po signálu z DovoApp (`doPost` → `signalZpracuj`, do ~1–2 min; přijímá i kopie VÝVOJ) a v noční kontrole (`kurzyVse_`).

1. Ověří řádek (osoba je v ZÁPIS v měsících se službou, dny služby v kurzu jsou prázdné, na kartě FPD je místo).
2. Do dnů služby v kurzu (a soboty po pátečním konci) zapíše **K**.
3. Na kartu FPD zapíše za každý měsíc řádek **Kurz FPD** (hodiny N × 7,5 − S × 16, i záporné) a za každý svátek ve všední den **Kurz VZS** 7,5 h (jen u kurzu). Poznámka nese značku `KURZ#<id>`, podle které se při změně nebo zrušení řádky najdou a odstraní.
4. Do listu KURZY zapíše stav, výsledek po měsících a otisk (změna jména/dat/zrušení = přepočet).

## Vzorce ve SPRÁVCI (DovoTab)

- KÓDY: kód **K** (Nepřítomnost, FPD 0 – neutrální; výsledek nese jen Kurz FPD). Odkazy na KÓDY rozšířeny do ř. 80 (EXP AQ/AS, IMP N3, IMP FPD F2), seznam kódů ve směnách AQ2:AQ79 / AS2:AS79.
- IMP FPD F2 (kontrola karty FPD): `Kurz FPD` se započte i v den služby osoby; `Kurz VZS` dostane text „VZS z kurzu – nezapočte se do FPD“, takže do FPD nejde.
- VZS C2:C121: šarže svátku (VZS_KRED, datum svátku) dostane u osoby hodiny řádků „VZS z kurzu“ z TOKY se stejným datem.
- Současně opraven KALENDÁŘ!I (VZS připsané směně) – od 29. 11. 2026 v něm byly omylem dny v týdnu a tabulky nepřipisovaly VZS za službu ve svátek. Den v týdnu je teď v KALENDÁŘ!K.
