# Upozornění do telefonu (Web Push)

## Jak to funguje
1. Uživatel v účtu → Upozornění klepne na „Zapnout na tomto zařízení“. Telefon vydá odběr, server ho uloží k přihlášení zařízení (`upz_<otisk tokenu>`).
2. Akce v `Api.gs` po uložení změny ohlásí událost (`hlas`). `Upozorneni.gs` vybere zařízení osob, které mají daný druh zapnutý.
3. `WebPush.gs` text zašifruje, podepíše a předá službě Applu / Googlu. Přečte ho až telefon (`web/sw.js`).

Odhlášení, změna hesla, odhlášení všech zařízení a odchod osoby odběr zruší. Ruční úpravy přímo v tabulkách DovoTab upozornění neposílají.
Doručení není zaručené (telefon bez signálu, úspora baterie) – nehodí se ke svolávání.

## Nasazení
1. Sloučit větev `notifikace` do `main`: web se nasadí na hlavní adresu i `/vyvoj/`, server jen na VÝVOJ. Tlačítko Upozornění se ukáže, až když ho zná server.
2. Actions → „Nasazení serveru DovoApp“ → PROVOZ → schválit. Po nasazení jsou upozornění hned dostupná **všem** (každý si je na telefonu zapne sám).
3. Správce na svém telefonu: účet → Upozornění → Zapnout → Poslat zkušební (telefon zamknout). Ověřit iPhone i Android.
4. Zkouška výměny mezi dvěma správci nebo zápisu provedeného druhým správcem.
5. Kdyby zkouška selhala: Správa aplikace → Upozornění do telefonu → „Jen pro správce“ nebo „Vypnutá pro všechny“, po opravě zpět „Pro všechny uživatele“.
6. Po zapsání VZS PŘEVOD tamtéž zapnout připomínky propadajících VZS.

## Když něco nefunguje
- **Hned vypnout:** Správa aplikace → „Vypnutá pro všechny“. Nic se nenasazuje, zbytek aplikace běží dál.
- Poslední chyba odeslání je ve Správě aplikace, podrobnosti v protokolu Spuštění.
- Vlastnosti `VAPID_PRIV` a `VAPID_PUB` nemazat: všechna zařízení by musela odběr obnovit (stane se samo až po otevření aplikace a vydání nového odběru).

## Sestavení knihovny `api/WebPushLib.gs`
`npm i @noble/curves@1.9.7 @noble/ciphers@1.3.0 @noble/hashes@1.8.0 esbuild`, soubor `lib.js`:
```js
export { p256 } from '@noble/curves/p256';
export { gcm } from '@noble/ciphers/aes';
export { sha256 } from '@noble/hashes/sha2';
export { hkdf } from '@noble/hashes/hkdf';
```
`npx esbuild lib.js --bundle --minify --format=iife --global-name=WebPushLib --target=es2019 --supported:bigint=true --legal-comments=none`
