# Bikemoko setup guide

Do these in order. Each part tells you every click. Take your time.

---

## Part 1. Put the Android "key" into GitHub (about 15 minutes)

**Why:** this key is like the app's signature. With it, every new version of the app can update the old one on the phones. Without it, staff would have to delete the app (and its data) to update.

**What you need before you start:**
- A computer (not a phone) with Google Chrome.
- The 3 files Claude sent you in the chat: `bikemoko.keystore`, `keystore-base64.txt`, `passwords.txt`.

### Step A. Save the 3 files somewhere safe first
1. On the computer, find the 3 files Claude sent you. If you downloaded them, they are in your **Downloads** folder.
2. Open Chrome. At the very top there is a long white bar (the address bar). Click it, type `drive.google.com` and press the **Enter** key.
3. You now see Google Drive. On the left, click the big **+ New** button.
4. Click **New folder**. Type `Bikemoko keys`. Click **Create**.
5. Double-click the new **Bikemoko keys** folder to open it.
6. Drag the 3 files from your Downloads folder into the Chrome window. Wait until you see all 3 file names in the folder.
7. Done. Never send these files to anyone.

### Step B. Open the place in GitHub where secrets go
1. In Chrome, click the address bar at the top, type `github.com/genestjan/genestjan/settings/secrets/actions` and press **Enter**.
2. If GitHub asks you to sign in, sign in with your GitHub account.
3. You should see a page titled **Actions secrets and variables**. Under it there are two tabs: **Secrets** and **Variables**. Make sure **Secrets** is underlined. If not, click **Secrets**.
4. If you see "404" or "page not found": you are not signed in as the owner of the repository. Sign out and sign in with the right account, then try again.

### Step C. Add secret number 1 (the key itself)
1. Click the green button **New repository secret** (right side of the page).
2. You now see two boxes: **Name** and **Secret**.
3. Click inside the **Name** box and type exactly: `BIKEMOKO_KEYSTORE_BASE64`
4. On your computer, open the file `keystore-base64.txt` (double-click it; it opens in Notepad). It is one very long line of letters.
5. In Notepad press **Ctrl** and **A** together (this selects everything). Then press **Ctrl** and **C** together (this copies it).
6. Go back to Chrome. Click inside the big **Secret** box. Press **Ctrl** and **V** together (this pastes it). The box fills with the long text.
7. Click the green **Add secret** button at the bottom.
8. You should now see `BIKEMOKO_KEYSTORE_BASE64` in a list. 

### Step D. Add secret number 2 (the password)
1. Open the file `passwords.txt` in Notepad. It has 3 lines.
2. Look at the first line. It starts with `BIKEMOKO_KEYSTORE_PASSWORD=`. The password is everything **after** the `=` sign.
3. Select only the password with your mouse (click just after the `=`, hold the mouse button, drag to the end of the line). Press **Ctrl** + **C**.
4. In Chrome click **New repository secret**.
5. **Name:** type `BIKEMOKO_KEYSTORE_PASSWORD`
6. **Secret:** click inside and press **Ctrl** + **V**.
7. Click **Add secret**.

### Step E. Add secret number 3 (the key name)
1. Click **New repository secret**.
2. **Name:** type `BIKEMOKO_KEY_ALIAS`
3. **Secret:** type `bikemoko` (all small letters).
4. Click **Add secret**.

### Step F. Add secret number 4 (the same password again)
1. Click **New repository secret**.
2. **Name:** type `BIKEMOKO_KEY_PASSWORD`
3. **Secret:** paste the same password as in Step D (press **Ctrl** + **V**; if it is gone, copy it again from `passwords.txt`).
4. Click **Add secret**.

### Step G. Check
1. You should now see **4** names in the list:
   `BIKEMOKO_KEYSTORE_BASE64`, `BIKEMOKO_KEYSTORE_PASSWORD`, `BIKEMOKO_KEY_ALIAS`, `BIKEMOKO_KEY_PASSWORD`.
2. If one has a typo in its name, click the bin icon next to it and add it again.
3. Send Claude the message: **keys added**. Claude will build the official app. Its file will be called `Bikemoko.apk`.

Important: do not install `Bikemoko-unsigned-test.apk` on the shop phones. Wait for `Bikemoko.apk`.

---

## Part 2. Create the shared database on Supabase (20 minutes, free)

This lets the counter PC and every phone see the same stock and jobs.

1. Open **supabase.com** and click **Sign in** (use the same account as your Fetch app).
2. Click **New project**.
3. **Name**: `bikemoko`. **Database password**: click **Generate a password**, then copy it into your "Bikemoko keys" folder in Google Drive. **Region**: choose **Southeast Asia (Singapore)**. Click **Create new project**. Wait about 2 minutes.
4. In the left menu, click **SQL Editor** (the icon that looks like a page with `>_`).
5. Click **New query**.
6. Open this link in another tab: **github.com/genestjan/genestjan/blob/claude/vigilant-archimedes-hs65fw/bikemoko/supabase/schema.sql**. Click the **copy** icon (two squares) at the top right of the file.
7. Go back to Supabase, click inside the big empty box, paste (Ctrl + V), and click **Run** (bottom right). It should say **Success. No rows returned**.
   Run the **whole** file. If you already ran it before, run it again: the file now has new parts for Cash Flow, and running it twice is safe.
8. In the left menu, click **Authentication**, then **Users**, then **Add user**, then **Create new user**.
9. Type the owner's email and a password. Tick **Auto Confirm User**. Click **Create user**. Write the email and password in your Google Drive folder.
10. Repeat step 8 and 9 for each device (for example: counter PC, mechanic phone, warehouse phone). One login per device is fine.
11. In the left menu, click **Project Settings** (the gear at the bottom), then **API** (or **Data API**).
12. Copy the **Project URL** (looks like `https://abcd.supabase.co`). Keep this tab open.

Now tell GitHub about the database:

13. Go back to **github.com/genestjan/genestjan**, click **Settings**, then **Secrets and variables**, then **Actions**.
14. Click the **Variables** tab (next to Secrets). Click **New repository variable**.
15. Name: `BIKEMOKO_SUPABASE_URL`. Value: the Project URL you copied. Click **Add variable**.
16. Back in Supabase on the same API page, copy the **anon public** key (a long text starting with `eyJ`).
17. In GitHub click **New repository variable**. Name: `BIKEMOKO_SUPABASE_ANON_KEY`. Value: paste the anon key. Click **Add variable**.
18. Tell Claude "Supabase added". Claude will rebuild the app with the database switched on.

---

## Part 3. Put the real shop data in (one time, on the counter PC)

1. Install the Windows app (Part 4) on the counter PC.
2. Open Bikemoko. Tap the **Rogel Bito-on** tile and type the PIN **1234**.
3. Go to **Settings**, then the **Data** tab. Click **Start fresh**, then **Yes, start fresh**. This removes the sample products, suppliers and customers but keeps your shop details and the labour price list.
4. In the same tab, use **Import products from CSV** and choose your product list. A ready template is in the repo at `bikemoko/products-template.csv`: open it in Google Sheets, fill one row per product, then **File, Download, Comma-separated values (.csv)**.
5. Go to **Settings**, then **Staff**. Add every real staff member with their own 4-digit PIN. Change Rogel's PIN from 1234.
6. Go to **Settings**, then **Shop**. Fill in the shop phone and a **Device code**, for example `PC1`.
7. Go to **Settings**, then the **Cloud** tab. Sign in with the owner email and password from Part 2.
8. Click **This device is the first one: upload its data**, read the warning, and confirm. You are now the owner in the cloud.

On every other device (phones):

1. Install the app, open **Settings**, then **Cloud**, and sign in with that device's email and password.
2. Under **Link this login to a staff member**, pick the person who uses this phone, type their PIN, and press **Link**.
3. Go to **Settings**, then **Shop**, and give this device its own code, for example `PH1`, `PH2`.

---

## Part 4. Install the apps

**Windows (counter PC)**
1. Open **github.com/genestjan/genestjan/releases/download/bikemoko-windows/Bikemoko-Setup.exe**. The file downloads.
2. Double-click it. If a blue box says **Windows protected your PC**, click **More info**, then **Run anyway**. (This appears because the app is new, not because something is wrong.)
3. Click **Next** until it finishes. Bikemoko appears on the desktop.

**Android (staff phones)**
1. On the phone, open **github.com/genestjan/genestjan/releases/tag/bikemoko-android** in Chrome.
2. Tap **Bikemoko.apk** to download it.
3. Tap the downloaded file. If the phone says installs from this source are blocked, tap **Settings**, switch on **Allow from this source**, then tap back and **Install**.
4. Open Bikemoko and allow the camera when it asks (for barcode scanning).

---

## Part 5. Before the first real sale

- Ask Bikemoko's accountant if the printed receipt needs BIR registration. Until then every receipt says "This is not an official receipt / BIR invoice."
- Do a test day: run 3 sales and 1 repair from estimate to billing, then check the stock counts.
