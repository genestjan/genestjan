# Bikemoko: the complete setup guide

Do the parts **in order**. Do one step, look at the screen, then do the next step.
If the screen looks different from what the step says, stop and send Claude a photo of your screen.

**What you need**
- A computer (laptop or desktop) with **Google Chrome**.
- The shop's counter PC (Windows).
- The staff phones (Android).
- About **2 hours** in total. You can stop after any Part and continue another day.

**Words you will see**
- **Click** = press the left mouse button once.
- **Double-click** = press the left mouse button twice, fast.
- **Address bar** = the long white bar at the very top of Chrome where website names go.
- **Ctrl + C** = hold the **Ctrl** key (bottom-left of the keyboard) and press **C**. This copies.
- **Ctrl + V** = hold **Ctrl** and press **V**. This pastes.
- **Ctrl + A** = hold **Ctrl** and press **A**. This selects everything.

---

## Part 1. Save the Android key and put it into GitHub (15 minutes)

**Why:** the key is the app's signature. With it, new versions of the app can update the old one on the phones.

### 1A. Download the 3 key files from the Claude chat
1. On the computer, open the Claude app or claude.ai and open this chat.
2. Scroll up until you find the message with **3 files**: `bikemoko.keystore`, `keystore-base64.txt`, `passwords.txt`.
3. Click the first file. Click **Download**. Do the same for the other 2 files.
4. The files are now in your **Downloads** folder. To check: press the **Windows key** and **E** together. A folder window opens. On the left, click **Downloads**. You should see the 3 files.

### 1B. Keep a safe copy in Google Drive
1. Open **Chrome**.
2. Click the **address bar**, type `drive.google.com` and press **Enter**.
3. On the left, click the big **+ New** button.
4. Click **New folder**. Type `Bikemoko keys`. Click **Create**.
5. **Double-click** the **Bikemoko keys** folder to open it.
6. Go back to the Downloads folder window. Hold **Ctrl** and click each of the 3 files, so all 3 are blue.
7. Drag them (hold the left mouse button on one of them, move the mouse) onto the Chrome window, then let go.
8. Wait until all 3 file names appear in the folder. Never send these files to anyone.

### 1C. Open GitHub's secret box
1. In Chrome, click the **address bar**, type `github.com/genestjan/genestjan/settings/secrets/actions` and press **Enter**.
2. If GitHub asks you to sign in, type your GitHub email and password and click **Sign in**.
3. You should see the title **Actions secrets and variables**. Under it are two tabs: **Secrets** and **Variables**. Click **Secrets**.
4. If you see **404** or **Page not found**: you are signed in with the wrong account. Click your round picture at the top right, click **Sign out**, then sign in with the account that owns `genestjan`.

### 1D. Secret 1: the key
1. Click the green button **New repository secret** (right side).
2. You see two boxes, **Name** and **Secret**.
3. Click in **Name** and type exactly: `BIKEMOKO_KEYSTORE_BASE64`
4. In the Downloads folder, **double-click** `keystore-base64.txt`. Notepad opens with one very long line.
5. Press **Ctrl + A**, then **Ctrl + C**.
6. Go back to Chrome. Click inside the big **Secret** box. Press **Ctrl + V**. The box fills with text.
7. Click the green **Add secret** button at the bottom.
8. You are back at the list and you see `BIKEMOKO_KEYSTORE_BASE64`.

### 1E. Secret 2: the password
1. **Double-click** `passwords.txt`. Notepad shows 3 lines.
2. The first line starts with `BIKEMOKO_KEYSTORE_PASSWORD=`. The password is everything **after** the `=` sign.
3. Click just after the `=`. Hold the left mouse button and drag to the end of that line. The password turns blue. Press **Ctrl + C**.
4. In Chrome, click **New repository secret**.
5. **Name:** type `BIKEMOKO_KEYSTORE_PASSWORD`
6. **Secret:** click inside, press **Ctrl + V**.
7. Click **Add secret**.

### 1F. Secret 3: the key name
1. Click **New repository secret**.
2. **Name:** type `BIKEMOKO_KEY_ALIAS`
3. **Secret:** type `bikemoko` (all small letters).
4. Click **Add secret**.

### 1G. Secret 4: the same password again
1. Click **New repository secret**.
2. **Name:** type `BIKEMOKO_KEY_PASSWORD`
3. **Secret:** press **Ctrl + V** (same password as 1E; if nothing appears, copy it again from `passwords.txt`).
4. Click **Add secret**.

### 1H. Check and tell Claude
1. The list must show **4** names: `BIKEMOKO_KEYSTORE_BASE64`, `BIKEMOKO_KEYSTORE_PASSWORD`, `BIKEMOKO_KEY_ALIAS`, `BIKEMOKO_KEY_PASSWORD`.
2. A name spelled wrong? Click the **bin icon** on its row, click **Yes, remove this secret**, and add it again.
3. In the Claude chat, send: **keys added**

---

## Part 2. Create the shared database on Supabase (25 minutes, free)

**Why:** so the counter PC and every phone see the same stock, jobs and sales.

### 2A. Make the project
1. In Chrome, click the **address bar**, type `supabase.com/dashboard` and press **Enter**.
2. If you see **Sign in**, sign in with the same account you used for the Fetch app (click **Continue with GitHub** if that is how you signed up).
3. Click the green **New project** button.
4. **Organization:** leave what is selected.
5. **Project name:** type `bikemoko`
6. **Database password:** click **Generate a password**. Then click the **copy** icon next to it.
7. Open your **Bikemoko keys** folder in Google Drive (Part 1B), click **+ New**, click **Google Docs**, press **Ctrl + V** to paste the password, and type `Supabase database password` above it. Close that tab.
8. **Region:** click the box and choose **Southeast Asia (Singapore)**.
9. Click **Create new project**. Wait 2 to 3 minutes until the page says the project is ready.

### 2B. Put the Bikemoko tables in
1. Open a **new Chrome tab**: press **Ctrl + T**.
2. In the address bar type `github.com/genestjan/genestjan/blob/claude/vigilant-archimedes-hs65fw/bikemoko/supabase/schema.sql` and press **Enter**. A long page of code appears.
3. Above the code, on the right, find the small **copy** icon (two squares on top of each other). Click it. You may see "Copied!".
4. Click the Supabase tab at the top of Chrome to go back.
5. On the far left of Supabase there is a thin column of icons. Click the one that looks like **>_** (it says **SQL Editor** when you point at it).
6. Click **+ New query** (or the **+** button).
7. Click inside the big empty box. Press **Ctrl + V**. The box fills with code.
8. Click the green **Run** button (bottom right). Wait.
9. You should see **Success. No rows returned**. If you see red text instead, take a photo and send it to Claude.
10. Note: if you ever ran this file before, run it again anyway. Running it twice is safe.

### 2C. Make a login for each device
1. On the left icon column, click the icon with **two people** (**Authentication**).
2. Click **Users**.
3. Click **Add user**, then **Create new user**.
4. **Email:** type Rogel's email. **Password:** make a password and write it in your Google Doc from 2A.
5. Tick the box **Auto Confirm User**.
6. Click **Create user**. Rogel's email now shows in the list.
7. Do steps 3 to 6 again for each other device, for example: `counter@...`, `mechanic1@...`, `warehouse@...`. (Each phone or PC needs its own login. Use real email addresses you control.) Write every email and password in the Google Doc.

### 2D. Copy the 2 connection codes
1. At the top of the Supabase page, click the **Connect** button.
2. A window opens. Find **Project URL** (it looks like `https://abcdefgh.supabase.co`). Click its **copy** icon.
3. Paste it into your Google Doc with the label `URL`.
4. In the same window find the **anon** or **publishable** key (a long text that starts with `eyJ` or `sb_publishable_`). Click its copy icon and paste it in the Google Doc with the label `KEY`.
5. If there is no **Connect** button: click the **gear icon** at the bottom left (**Project Settings**), then **API** or **Data API** for the URL, and **API Keys** for the key.

### 2E. Give the 2 codes to GitHub
1. Go to the GitHub tab (or type `github.com/genestjan/genestjan/settings/variables/actions` in the address bar and press **Enter**).
2. Make sure the **Variables** tab is selected (not Secrets).
3. Click **New repository variable**.
4. **Name:** `BIKEMOKO_SUPABASE_URL`. **Value:** paste the URL from your Google Doc. Click **Add variable**.
5. Click **New repository variable** again.
6. **Name:** `BIKEMOKO_SUPABASE_ANON_KEY`. **Value:** paste the KEY. Click **Add variable**.
7. In the Claude chat, send: **Supabase added**
8. Wait until Claude says the new apps are ready (about 10 minutes).

---

## Part 3. Install the app on the counter PC (5 minutes)

1. On the **counter PC**, open **Chrome**.
2. In the address bar type `github.com/genestjan/genestjan/releases/download/bikemoko-windows/Bikemoko-Setup.exe` and press **Enter**. A download starts.
3. When it finishes, click the downloaded file at the top right of Chrome (or open the **Downloads** folder and **double-click** `Bikemoko-Setup.exe`).
4. A blue box may say **Windows protected your PC**. Click the small words **More info**, then click **Run anyway**. (This shows because the app is new. It is safe.)
5. Click **Next**, then **Install**, then **Finish**.
6. A **Bikemoko** icon (black circle with a white gear) is now on the desktop. Double-click it.
7. You see the Bikemoko welcome animation, then the app.

---

## Part 4. Put the real shop data in (on the counter PC, 30 to 60 minutes)

### 4A. Sign in as Rogel
1. In the app, the box **Who is using this device?** appears. Click **Rogel Bito-on**.
2. Type the PIN **1 2 3 4**.

### 4B. Remove the practice data
1. On the left menu, click **Settings** (gear icon, near the bottom).
2. At the top, click the **Data** tab.
3. Find **Start fresh for the real shop**. Click the red **Start fresh** button.
4. Click **Yes, start fresh**. The sample products, suppliers and customers are gone. Shop details and the labour price list stay.

### 4C. Fill in the shop details
1. Click the **Shop** tab.
2. Check the shop name and address. Type the shop phone number.
3. **Device code:** type `PC1`.
4. Click **Save shop details**.

### 4D. Add the real staff
1. Click the **Staff** tab.
2. Click **Rogel Bito-on**. Change the PIN to a new 4-digit number only Rogel knows. Click **Save**.
3. Click **Add staff**. Type the name, choose the **Role** (Cashier, Service advisor, Mekaniko, Warehouse), and type a 4-digit PIN.
4. For a **Mekaniko**, choose the **Labour share**: **65% mechanic / 35% shop** or **100% mechanic / 0% shop**.
5. Click **Save**. Repeat for every staff member.

### 4E. Make the product list in Google Sheets
1. Open a new Chrome tab (**Ctrl + T**). Type `github.com/genestjan/genestjan/blob/claude/vigilant-archimedes-hs65fw/bikemoko/products-template.csv` and press **Enter**.
2. On the right, above the table, click the **Download raw file** icon (an arrow pointing down). The template downloads.
3. Open a new tab. Type `sheets.google.com` and press **Enter**. Click the big **+** (Blank spreadsheet).
4. Click **File**, then **Import**, then **Upload**, then **Browse**. Choose `products-template.csv` from Downloads. Click **Import data**.
5. You see the column titles in row 1 and 2 example rows. Delete the 2 example rows (click the row number **2** on the left, hold **Shift**, click **3**, right-click, **Delete rows 2 - 3**).
6. Type one product per row:
   - **sku**: leave **empty**. The app makes the item code (like BRK-0012) for you.
   - **barcode**: the number under the barcode on the box, or leave empty.
   - **name**, **category** (for example Brakes, Tyres & Tubes, Drivetrain), **brand**.
   - **cost** and **price**: numbers only, no ₱ sign (for example `520`).
   - **store_qty** and **warehouse_qty**: how many you have now in each place.
   - **store_reorder** and **warehouse_reorder**: the number at which you want a "low stock" warning.
   - **serialized**: `yes` for bikes and frames with a serial number, otherwise `no`.
7. When done: click **File**, **Download**, **Comma-separated values (.csv)**.

### 4F. Import the product list
1. Back in the Bikemoko app: **Settings**, then **Data**.
2. Under **Import products from CSV**, click **Choose CSV file** and choose the file you just downloaded.
3. Look at the preview table. Rows with a problem are marked in red with the reason. Fix those in Google Sheets and download again.
4. Click the **Import** button (it says how many products, for example **Import 120 products**). Then click **Inventory** on the left menu: your products are there with item codes.

### 4G. Add suppliers and their payment terms
1. Click **Suppliers** on the left. Click **Add supplier**.
2. Type the name, contact person and phone.
3. **Payment terms**: choose **Cash when ordering**, **Cash on delivery**, **30 days**, or **60 days**.
4. Click **Save**. Then in the same window add the products this supplier sells and their price.

### 4H. Tell the app how much money you have today
1. Click **Cash Flow** on the left.
2. Type how much is in the **Cash drawer**, **GCash**, **Maya** and **Bank** right now.
3. Click **Save my balances**.
4. Click the **Planned expenses** tab, then **Add expense**. Add electricity, water, internet, rent, payroll, tax, sales incentives and marketing, each with its amount and next due date.

### 4I. Connect this PC to the cloud
1. **Settings**, then the **Cloud** tab.
2. Type Rogel's email and password from Part 2C. Click **Sign in**.
3. Click **This device is the first one: upload its data**. Read the message and click to confirm.
4. Wait until **Waiting** shows **0**.

---

## Part 5. Set up each staff phone (10 minutes per phone)

1. On the **phone**, open **Chrome**.
2. In the address bar type `github.com/genestjan/genestjan/releases/tag/bikemoko-android` and tap **Go**.
3. Scroll down to **Assets**. Tap **Bikemoko.apk**. The download starts.
4. When it finishes, tap **Open** at the bottom of the screen.
5. If the phone says **For your security, your phone is not allowed to install unknown apps**: tap **Settings**, switch on **Allow from this source**, tap the **back arrow**, then tap **Install**.
6. Tap **Open**. Allow the **camera** when asked (for scanning barcodes).
7. In the app tap the **More** button (bottom right), then **Settings**, then **Cloud**.
8. Type that phone's email and password from Part 2C. Tap **Sign in**.
9. Under **Link this login to a staff member**, pick the person who uses this phone, type their PIN, and tap **Link**.
10. Tap the **Shop** tab. **Device code:** type `PH1` for the first phone, `PH2` for the second, and so on. Tap **Save shop details**.
11. Wait a minute. The products and jobs from the counter PC appear on the phone.

---

## Part 6. Test day before the first real customer (1 hour)

1. On the counter PC, do **3 practice sales** (POS Checkout: scan or tap a product, press **F4**, choose payment, confirm).
2. Do **1 repair**: **Estimates & Jobs**, **New estimate**, add a service and a part, **Approve and schedule**, then on the mechanic's phone open **My Jobs**, start the timer, tick the checklist, tap **Mark ready and notify**. Then bill it in **POS Checkout**, tab **Ready repair jobs**.
3. Go to **Inventory** and check the stock went down correctly.
4. Print a few barcode stickers (**Inventory**, **Print 50x30 stickers**) and scan one with the barcode gun or the phone camera.
5. Ask the shop's accountant whether the printed receipt needs BIR registration. Until then every receipt says "This is not an official receipt / BIR invoice."
6. If anything looks wrong, take a photo and send it to Claude.
