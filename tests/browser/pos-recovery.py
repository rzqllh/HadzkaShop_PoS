"""Browser-only fixture: renders the real POS component; no DB, provider, login or real payment."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from tempfile import TemporaryDirectory
from threading import Thread
import subprocess
from playwright.sync_api import sync_playwright, expect

SCOPE = "a" * 64
KEY = "hadzka.checkout.recovery.v1:" + SCOPE
TX = "123e4567-e89b-42d3-a456-426614174099"
UUID = "123e4567-e89b-42d3-a456-426614174088"

def scenario(browser, url, mode):
    context = browser.new_context(viewport={"width":1280,"height":900})
    context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url.rsplit("/",1)[0]+"/") else route.abort("blockedbyclient"))
    page = context.new_page()
    state = {"submits":0,"status":"PENDING" if mode=="qris" else "COMPLETED","id":None,"lookup":"found"}
    def api(route):
        request = route.request
        if request.url.endswith("/submit"):
            data = request.post_data_json
            state["submits"] += 1
            state["id"] = data["clientRequestId"]
            if mode=="lost":
                route.abort("failed")
                return
            route.fulfill(json={"success":True,"status":state["status"],"message":"Fixture","transactionId":TX})
        elif request.url.endswith("/recover"):
            data = request.post_data_json
            if state["lookup"]=="unavailable":
                route.abort("failed")
                return
            if data["scope"]==SCOPE and data["clientRequestId"]==state["id"]:
                route.fulfill(json={"kind":"found","transactionId":TX,"status":state["status"]})
            else:
                route.fulfill(json={"kind":"missing"})
        elif request.url.endswith("/status"):
            route.fulfill(json={"status":state["status"]})
        else:
            route.abort("failed")
    page.route("**/fixture-api/**",api)
    page.route("**/api/transactions/**",api)
    page.goto(url + ("?hold=1" if mode=="held" else ""))
    product = page.get_by_role("button", name="Tambah Fixture item ke keranjang")
    expect(product).to_be_enabled()
    return context,page,state,product

def begin(page,product,method):
    product.click()
    page.get_by_role("button",name="Lanjut ke pembayaran").click()
    if method=="CASH":
        page.get_by_label("Uang diterima").fill("10000")
        page.get_by_role("button",name="Bayar tunai").click()
    else:
        page.get_by_role("button",name="Bayar QRIS").click()

def marker(page):
    return page.evaluate("(key)=>JSON.parse(sessionStorage.getItem(key))", KEY)

def run(browser,url):
    # Lost response is a successful synthetic server commit, but the client sees a network error.
    context,page,state,product=scenario(browser,url,"lost")
    begin(page,product,"CASH")
    expect(page.get_by_text("Status pembayaran belum diketahui.",exact=False)).to_be_visible()
    assert state["submits"]==1 and marker(page)=={"version":1,"clientRequestId":state["id"],"paymentMethod":"CASH"}
    page.reload()
    expect(page.get_by_role("link",name="Lihat struk")).to_have_attribute("href","/receipt/"+TX)
    expect(product).to_be_enabled(timeout=10000)
    assert state["submits"]==1 and marker(page) is None
    context.close()
    print("PASS cash lost response + reload: one submit and verified receipt")

    context,page,state,product=scenario(browser,url,"qris")
    begin(page,product,"QRIS")
    expect(page.get_by_text("Menunggu konfirmasi QRIS.",exact=False)).to_be_visible()
    page.goto(url.replace("index.html","away.html"))
    page.go_back()
    expect(page.get_by_text("Menunggu konfirmasi QRIS.",exact=False)).to_be_visible()
    expect(product).to_be_disabled()
    assert state["submits"]==1
    state["status"]="COMPLETED"
    expect(page.get_by_role("link",name="Lihat struk")).to_have_attribute("href","/receipt/"+TX,timeout=12000)
    expect(product).to_be_enabled(timeout=12000)
    assert state["submits"]==1 and marker(page) is None
    context.close()
    print("PASS QRIS pending + Back: lock, existing poll, one submit")

    context,page,state,product=scenario(browser,url,"held")
    begin(page,product,"CASH")
    page.wait_for_function("typeof window.fixtureRelease === 'function'")
    page.evaluate("dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
    expect(page.get_by_text("Transaksi sebelumnya perlu diperiksa")).to_be_visible()
    expect(product).to_be_disabled()
    expect(page.get_by_role("button",name="Selesai rekonsiliasi")).to_have_count(0)
    assert marker(page) is not None and state["submits"]==1
    page.evaluate("window.fixtureRelease()")
    expect(page.get_by_role("link",name="Lihat struk")).to_have_attribute("href","/receipt/"+TX,timeout=12000)
    expect(product).to_be_enabled(timeout=12000)
    assert marker(page) is None and state["submits"]==1
    context.close()
    print("PASS synthetic persisted pageshow during held submit: lookup queued and lock retained")

    context,page,state,product=scenario(browser,url,"missing")
    page.evaluate("([k,id])=>sessionStorage.setItem(k,JSON.stringify({version:1,clientRequestId:id,paymentMethod:'CASH'}))",[KEY,UUID])
    state["lookup"]="unavailable"
    page.reload()
    expect(page.get_by_text("Transaksi sebelumnya perlu diperiksa")).to_be_visible()
    expect(product).to_be_disabled()
    expect(page.get_by_role("button",name="Selesai rekonsiliasi")).to_have_count(0)
    assert marker(page) is not None
    state["lookup"]="found"
    page.get_by_role("button",name="Periksa lagi").click()
    confirm=page.get_by_role("button",name="Selesai rekonsiliasi")
    expect(confirm).to_be_disabled()
    page.get_by_role("checkbox").check()
    confirm.click()
    expect(product).to_be_enabled()
    assert marker(page) is None and state["submits"]==0
    context.close()
    print("PASS unavailable remains locked; missing requires manual acknowledgement and recheck")

with TemporaryDirectory(prefix="hadzka-pos-browser-") as output:
    subprocess.run(["node","scripts/build-pos-recovery-fixture.mjs",output],check=True)
    server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=output))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(headless=True)
            try:
                run(browser,f"http://127.0.0.1:{server.server_port}/index.html")
            finally:
                browser.close()
    finally:
        server.shutdown()
