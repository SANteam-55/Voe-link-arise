# VOE-Keeper (`voe.sx` 60-Day Inactivity Bypass, Rotating Redirect Handler & Decoy Detection System)

Yeh repository **`voe.sx`** par hosted videos ko **60-day inactivity deletion policy** se bachane ke liye ek 100% automated, standalone **GitHub Actions + Python Playwright (Xvfb Stealth)** system hai.

Har **15 din** mein (`1st` aur `16th` tarikh ko subah `06:00 UTC` par), yeh bot automatically aapke `links.txt` ke saare `voe.sx` links ko open karta hai, rotating delivery domains (jaise `vtbe.to` wagairah) ke redirects ko follow karta hai, ad popups ko block karta hai, aur **40 seconds** tak real HLS (`.m3u8` / `.ts`) video stream play karta hai taaki aapka 60-day deletion counter hamesha reset rahe.

---

## Key Features (Kya-Kya Khaas Hai?)

1. **Automatic URL Normalizer**: Aap `links.txt` mein normal link (`https://voe.sx/abc123xyz`) dalein ya embed link (`https://voe.sx/e/abc123xyz`), bot khud use `/e/{id}` embed format mein convert kar leta hai.
2. **Rotating Domain Redirect Handler**: `voe.sx` aksar HTTP 301/302 aur JavaScript (`window.location.href`) se browser ko naye delivery domains par bhejta hai. Bot 12 seconds tak redirects settle hone ka wait karta hai aur loop guard ke saath final domain log karta hai.
3. **"Big Buck Bunny" Decoy Trap Detector (CRITICAL)**: Jab VOE kisi bot/IP ko suspect karta hai, toh woh HTTP 403 error dene ke bajaye ek fake sample video (**"Big Buck Bunny"**) play kar deta hai — jisse real video par view count NAHI hota! Yeh script har `.m3u8`, `.ts`, aur `.mp4` network request ko inspect karti hai:
   - Agar URL ya metadata mein `bigbuckbunny`, `big_buck_bunny`, `bbb`, `test-videos`, ya `sample` milta hai, toh turant **`DECOY_WARNING`** alert deti hai.
   - Jab asli `hls-vod` / `.ts` segments stream hote hain aur 40 seconds playback poora hota hai, tabhi **`VERIFIED_40S`** mark karti hai.
4. **Xvfb Real Headed Browser**: Linux GitHub Runner par `xvfb-run` virtual display (`1280x720x24`) ke andar Chromium ko `headless=False` mode mein chalata hai taaki anti-bot checks bypass ho sakein.
5. **60-Day GitHub Cron Keepalive**: Har run ke baad `last_run.log` file repo mein auto-commit hoti hai (`chore: update voe keepalive log [skip ci]`), jisse GitHub Actions kabhi bhi 60 days inactivity ki wajah se aapka workflow disable nahi karega.

---

## 1. Apne `voe.sx` Video Links Kaise Add ya Remove Karein? (`links.txt`)

Aapko Python code (`voe_bot.py`) chhune ki bilkul zaroorat nahi hai:

1. Apne GitHub repository mein **`links.txt`** file par click karein.
2. Top-right corner mein **Pencil icon (Edit this file)** par click karein.
3. Har line par **ek `voe.sx` link** paste karein:
   ```text
   # Mere Movies & Backup Links
   https://voe.sx/e/x7k9m2p4q8w1
   https://voe.sx/v3n8r5t2y6u9
   ```
4. `#` se shuru hone wali lines comment hoti hain (bot unhe skip kar dega) aur khali (blank) lines bhi ignore hoti hain.
5. Upar green button **"Commit changes..."** dabayein. Agle run se aapke naye links automatically verify honge!

---

## 2. Manual Run (1-Click Instant Testing) Kaise Karein?

Agar aap abhi turant check karna chahte hain ki bot sahi chal raha hai ya nahi:

1. Apne GitHub repository ke upar **`Actions`** tab par click karein.
2. Left sidebar mein **"VOE.SX 60-Day Keepalive & Decoy Detector"** workflow par click karein.
3. Right side mein **"Run workflow"** dropdown button par click karein aur green **"Run workflow"** button daba dein.
4. Kuch hi seconds mein workflow start ho jayega aur aap live logs dekh sakte hain.

---

## 3. `last_run.log` Mein Status & Decoy Alerts Kaise Check Karein?

Har run ke baad repository ke main folder mein **`last_run.log`** file update ho jati hai. Ismein har link ke aage 3 mein se ek status likha hoga:

- **`STATUS: VERIFIED_40S`** ✅
  - **Matlab**: Sab kuch 100% sahi raha! Asli HLS video segments (`hls-vod` / `.ts`) load huye aur video 40 seconds tak play hua. Aapki file ka 60-day timer reset ho chuka hai.
- **`STATUS: DECOY_WARNING`** ⚠️
  - **Matlab**: Alert! VOE ke anti-bot system ne GitHub Actions ke IP address ko suspect kiya aur asli video ke bajaye **"Big Buck Bunny"** sample video chala diya. Iska view count NAHI hua hai. Iska ilaj niche Step 4 (`PROXY_URL`) mein diya gaya hai.
- **`STATUS: FAILED`** ❌
  - **Matlab**: Link expire ho chuka hai, delete ho gaya hai, ya network timeout ki wajah se player load nahi hua. Apna link browser mein khol kar check karein.

---

## 4. Optional `PROXY_URL` Secret Kaise Lagayein? (Agar `DECOY_WARNING` Aaye)

Agar kabhi GitHub Actions ka default datacenter IP flag ho jaye aur `last_run.log` mein `DECOY_WARNING` dikhe, toh aap bina code badle apna Residential ya Rotating Proxy laga sakte hain:

1. Apne GitHub repository mein **`Settings`** tab par jayein.
2. Left menu mein **`Secrets and variables`** → **`Actions`** par click karein.
3. **"New repository secret"** button par click karein.
4. Details bharein:
   - **Name**: `PROXY_URL`
   - **Secret**: Apna proxy URL is format mein dalein:
     ```text
     http://username:password@proxy-server.com:8080
     ```
     *(Ya SOCKS5 ke liye: `socks5://username:password@proxy-server.com:1080`)*
5. **"Add secret"** par click karein.
6. Ab jab bhi `voe_bot.py` chalega, woh automatically `PROXY_URL` ko detect karke saara traffic aapke proxy se route karega!

---

## Repository File Structure

| File Name | Kaam (Purpose) |
| :--- | :--- |
| `links.txt` | Aapke saare `voe.sx` video links ki list (`#` comments supported). |
| `requirements.txt` | Python dependencies (`playwright` aur `playwright-stealth`). |
| `voe_bot.py` | Main automation bot (URL normalizer, redirect handler, popup blocker, 40s HLS loop, aur Big Buck Bunny decoy detector). |
| `.github/workflows/voe_keepalive.yml` | GitHub Actions workflow jo har 15 din (`0 6 1,16 * *`) aur manual button se Xvfb ke andar bot chalata hai. |
| `last_run.log` | Har run ka detailed audit report (`VERIFIED_40S`, `DECOY_WARNING`, `FAILED`) jo auto-commit hota hai. |
| `README.md` | Yeh complete Hindi/Hinglish control aur troubleshooting guide. |
