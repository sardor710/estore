"""
Installs (or updates) the Quick Import screen in the ERP side menu. Safe to rerun.

  docker exec -u root erp-backend rm -rf /tmp/qi    (a leftover folder would make the next line nest)
  docker cp scripts/erp/quick-import erp-backend:/tmp/qi
  docker cp /home/nick/ERP/quick-import-assets/. erp-backend:/tmp/qi/
      (xlsx.full.min.js = SheetJS 0.20.3 from cdn.sheetjs.com; sample from make-sample.cjs)
  docker exec erp-backend bash -c 'cd sites && ../env/bin/python /tmp/qi/install.py erp.tigr.uz'
"""
import json
import os
import sys
from urllib.parse import unquote

import frappe
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
COMPANY = "Zanko"


def read(name, mode="r"):
    with open(os.path.join(HERE, name), mode) as f:
        return f.read()


def usd_payable():
    if frappe.db.exists("Account", "Creditors USD - Z"):
        return
    parent = frappe.db.get_value("Account", "Creditors - Z", "parent_account")
    frappe.get_doc({"doctype": "Account", "account_name": "Creditors USD", "company": COMPANY, "parent_account": parent,
                    "account_type": "Payable", "account_currency": "USD"}).insert()
    print("account Creditors USD - Z created")


def fiscal_year_2027():
    if frappe.db.exists("Fiscal Year", "2027"):
        return
    frappe.get_doc({"doctype": "Fiscal Year", "year": "2027", "year_start_date": "2027-01-01", "year_end_date": "2027-12-31"}).insert()
    print("fiscal year 2027 created")


def public_file(source, name):
    target = frappe.get_site_path("public", "files", name)
    with open(target, "wb") as f:
        f.write(read(source, "rb"))
    url = "/files/" + name
    if not frappe.db.exists("File", {"file_url": url}):
        frappe.get_doc({"doctype": "File", "file_name": name, "file_url": url, "is_private": 0}).insert()


def thumbnails():
    """120px copies of product photos, so the search list stays fast on a phone."""
    folder = frappe.get_site_path("public", "files", "qi-thumbs")
    os.makedirs(folder, exist_ok=True)
    made = 0
    for url in frappe.get_all("Item", filters={"disabled": 0, "image": ["like", "/files/%"]}, pluck="image"):
        name = os.path.basename(unquote(url))
        source = frappe.get_site_path("public", "files", name)
        target = os.path.join(folder, name + ".jpg")
        if os.path.exists(target) or not os.path.exists(source):
            continue
        try:
            image = Image.open(source).convert("RGBA")
            image.thumbnail((120, 120))
            white = Image.new("RGB", image.size, "white")
            white.paste(image, mask=image.getchannel("A"))
            white.save(target, "JPEG", quality=80)
            made += 1
        except OSError as e:
            print("no thumbnail for", name, e)
    print("thumbnails made:", made)


NAME = "Quick Import"
# Saving needs accounting rights (purchase-only roles cannot submit an invoice or read the ledger).
ROLES = ["System Manager", "Accounts Manager"]


def block():
    script = "window.QI_HTML = " + json.dumps(read("page.html")) + "\n" + read("logic.js") + read("page.js") + "startQuickImport(root_element)\n"
    doc = frappe.get_doc("Custom HTML Block", NAME) if frappe.db.exists("Custom HTML Block", NAME) else frappe.new_doc("Custom HTML Block")
    if doc.is_new():
        doc.name = NAME
    doc.update({"private": 0, "html": '<div id="qi"></div>', "script": script, "style": read("page.css")})
    doc.set("roles", [{"role": r} for r in ROLES])
    doc.save()
    print("block saved:", doc.name)


def workspace():
    """The side menu entry, directly under Home."""
    doc = frappe.get_doc("Workspace", NAME) if frappe.db.exists("Workspace", NAME) else frappe.new_doc("Workspace")
    doc.update({"label": NAME, "title": NAME, "public": 1, "is_hidden": 0, "icon": "stock", "module": "Buying", "sequence_id": 1.5,
                "content": json.dumps([{"id": "qiBlock", "type": "custom_block", "data": {"custom_block_name": NAME, "col": 12}}])})
    doc.set("custom_blocks", [{"custom_block_name": NAME, "label": NAME}])
    doc.set("roles", [{"role": r} for r in ROLES])
    doc.save()
    print("workspace saved:", doc.name)


def old_link():
    """The earlier /quick-import address now opens the side menu screen."""
    name = frappe.db.get_value("Web Page", {"route": "quick-import"})
    doc = frappe.get_doc("Web Page", name) if name else frappe.new_doc("Web Page")
    doc.update({"title": NAME, "route": "quick-import", "published": 1, "content_type": "HTML",
                "main_section_html": '<p><a href="/app/quick-import">Open Quick Import</a></p>',
                "javascript": "location.replace('/app/quick-import')", "css": "", "insert_style": 0, "show_title": 0, "full_width": 1})
    doc.save()


def shortcut():
    ws = frappe.get_doc("Workspace", "Home")
    found = [s for s in ws.shortcuts if s.label == NAME]
    if found:
        found[0].url = "/app/quick-import"
    else:
        ws.append("shortcuts", {"type": "URL", "label": NAME, "url": "/app/quick-import", "color": "Green"})
        blocks = json.loads(ws.content or "[]")
        blocks.insert(0, {"id": "qiShortcut", "type": "shortcut", "data": {"shortcut_name": NAME, "col": 3}})
        ws.content = json.dumps(blocks)
    ws.save()


if __name__ == "__main__":
    frappe.init(site=sys.argv[1])
    frappe.connect()
    frappe.set_user("Administrator")
    usd_payable()
    fiscal_year_2027()
    public_file("xlsx.full.min.js", "quick-import-xlsx.js")
    public_file("quick-import-sample.xlsx", "quick-import-sample.xlsx")
    thumbnails()
    block()
    workspace()
    old_link()
    shortcut()
    frappe.db.commit()
    frappe.clear_cache()
