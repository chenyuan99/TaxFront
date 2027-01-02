"""Exercise the production worksheet with local synthetic entries and downloads."""

import json
import os
import unittest

from playwright.sync_api import expect, sync_playwright

ORIGIN = "http://127.0.0.1:4173"


class WorksheetAmounts(unittest.TestCase):
    def setUp(self):
        playwright = sync_playwright().start()
        self.addCleanup(playwright.stop)
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        self.addCleanup(browser.close)
        self.page = browser.new_page(viewport={"width": 390, "height": 844})
        self.page.route("**/*", lambda route: route.continue_()
                        if route.request.url.startswith(ORIGIN + "/") else route.abort())
        self.page.goto(ORIGIN + "/start")
        self.click("Start in browser")
        self.page.locator("#worksheet-year").select_option("2025")
        self.click("Continue")

    def click(self, label):
        self.page.get_by_role("button", name=label, exact=True).click()

    def download(self, label):
        with self.page.expect_download() as event:
            self.click(label)
        return event.value.path().read_bytes()

    def test_correct_save_and_reopen(self):
        wages = self.page.locator("#wages")
        wages.fill("10,000,00")
        self.click("Continue")
        expect(wages).to_have_value("10,000,00")
        expect(wages).to_have_attribute("aria-invalid", "true")
        wages.fill("10000")
        self.click("Continue")
        self.page.locator('input[name="deduction"]').last.check()
        self.page.locator("#enteredDeduction").fill("0")
        self.click("Continue")
        self.page.get_by_label("Compare federal payments").check()
        withheld = self.page.locator("#federalWithholding")
        withheld.fill("5,00")
        self.click("Save worksheet file")
        expect(self.page.get_by_text("Could not save.", exact=False)).to_be_visible()
        self.click("Calculate estimate")
        expect(withheld).to_have_value("5,00")
        withheld.fill("1,234.56")
        self.page.locator("#estimatedPayments").fill(".01")
        saved = self.download("Save worksheet file")
        self.assertEqual(json.loads(saved)["inputs"]["federalWithholding"], "1,234.56")
        self.page.reload()
        self.page.locator("#worksheet-file").set_input_files({
            "name": "synthetic.json", "mimeType": "application/json", "buffer": saved,
        })
        expect(self.page.locator("#worksheet-year")).to_have_value("2025")
        for _ in range(3):
            self.click("Continue")
        withheld.focus()
        expect(withheld).to_have_value("1234.56")
        withheld.press("Tab")
        self.assertEqual(self.download("Save worksheet file"), saved)
        self.click("Calculate estimate")
        total = self.page.get_by_text("Total federal payments", exact=True).locator("..")
        expect(total).to_contain_text("$1,234.57")
        report = self.download("Download draft worksheet text").decode()
        self.assertIn("Total federal payments: $1,234.57", report)
        self.click("Back to edit")
        withheld.focus()
        withheld.press("Tab")
        self.page.keyboard.press("Shift+Tab")
        expect(withheld).to_be_focused()
        self.page.keyboard.type("1")
        edited = self.download("Save worksheet file")
        self.assertEqual(json.loads(edited)["inputs"]["federalWithholding"], "1")
        self.click("Calculate estimate")
        expect(total).to_contain_text("$1.01")

    def test_applied_overpayment_round_trip_and_year_reset(self):
        self.click("Continue")
        self.page.locator('input[name="deduction"]').last.check()
        self.page.locator("#enteredDeduction").fill("0")
        self.click("Continue")
        compare = self.page.get_by_label("Compare federal payments")
        compare.check()
        self.page.get_by_label("Federal overpayment applied from 2024").fill("10.02")
        self.page.locator("#estimatedPayments").fill(".01")
        self.page.locator("#federalWithholding").fill("1234.56")
        saved = self.download("Save worksheet file")
        self.assertEqual(json.loads(saved)["version"], 4)
        self.page.reload()
        self.page.locator("#worksheet-file").set_input_files({
            "name": "synthetic.json", "mimeType": "application/json", "buffer": saved,
        })
        expect(self.page.locator("#worksheet-year")).to_have_value("2025")
        for _ in range(3):
            self.click("Continue")
        self.click("Calculate estimate")
        report = self.download("Download draft worksheet text").decode()
        self.assertIn("Total federal payments: $1,244.59", report)
        self.assertNotIn("$10.02", report)
        self.click("Edit Tax basics")
        self.page.locator("#worksheet-year").select_option("2026")
        reset = json.loads(self.download("Save worksheet file"))
        self.assertEqual(reset["version"], 2)
        self.assertFalse(reset["inputs"]["comparePayments"])
        self.assertNotIn("appliedOverpayment", reset["inputs"])
        self.assertEqual(reset["inputs"]["estimatedPayments"], "")
        self.assertEqual(reset["inputs"]["federalWithholding"], "")

    def test_edit_signed_loss_and_keep_confirmation(self):
        loss = self.page.locator("#netProfit")
        loss.fill("-12,345.67")
        loss.press("Tab")
        loss.focus()
        expect(loss).to_have_value("-12345.67")
        for key in ["End", "ArrowLeft", "ArrowLeft", "ArrowLeft", "Backspace", "Tab"]:
            self.page.keyboard.press(key)
        expect(loss).to_have_value("-1,234.67")
        dividends = self.page.locator("#qualifiedDividends")
        dividends.fill("5,000")
        confirmation = self.page.get_by_label("I confirmed these amounts")
        confirmation.check()
        dividends.focus()
        dividends.press("Tab")
        expect(confirmation).to_be_checked()
        dividends.fill("1")
        expect(confirmation).not_to_be_checked()


if __name__ == "__main__":
    unittest.main()
