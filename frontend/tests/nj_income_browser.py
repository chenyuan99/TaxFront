"""Run against a local production preview. Uses only synthetic NJ inputs."""

import json
import os
import unittest

from playwright.sync_api import expect, sync_playwright

ORIGIN = "http://127.0.0.1:4173"


class NjIncomeBrowser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        engine = sync_playwright().start()
        cls.addClassCleanup(engine.stop)
        cls.browser = engine.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        self.page = self.browser.new_page(viewport={"width": 390, "height": 844})
        self.addCleanup(self.page.close)
        self.page.route("**/*", lambda route: route.continue_()
                        if route.request.url.startswith(ORIGIN + "/") else route.abort())
        self.gross = self.page.locator("#nj-gross-income")
        self.summary = self.page.locator('[aria-labelledby="nj-summary"]')

    def button(self, name):
        return self.page.get_by_role("button", name=name, exact=True)

    def calculator(self, year="2024"):
        self.page.goto(ORIGIN + "/calculator")
        self.page.locator("#tax-year").select_option(year)
        self.page.locator("#state-of-residence").select_option("NJ")
        self.page.locator("#taxable-income").fill("50000")
        self.page.locator("#nj-resident-status").select_option("single")
        self.gross.fill("60000")
        return self.page.locator("#state-taxable-income")

    def worksheet(self, saved=None):
        self.page.goto(ORIGIN + "/start")
        if saved:
            self.page.locator("#worksheet-file").set_input_files({
                "name": "synthetic.json", "mimeType": "application/json", "buffer": saved,
            })
            expect(self.page.locator("#worksheet-year")).to_have_value("2025")
        else:
            self.button("Start in browser").click()
            self.page.locator("#worksheet-year").select_option("2025")
            self.page.get_by_label("Include a New Jersey resident estimate").check()
        self.button("Continue").click()
        self.button("Continue").click()
        if not saved:
            self.page.locator('input[name="deduction"]').last.check()
            self.page.locator("#enteredDeduction").fill("0")
        self.button("Continue").click()
        if not saved:
            self.page.locator("#nj-resident-status").select_option("single")
            self.gross.fill("60000")
        return self.page.locator("#njIncome")

    def save(self, expected):
        with self.page.expect_download() as download:
            self.button("Save worksheet file").click()
        saved = download.value.path().read_bytes()
        draft = json.loads(saved)
        self.assertEqual(draft["version"], 3)
        self.assertEqual(draft["inputs"]["njIncome"], expected)
        return saved

    def replace_by_tab(self, field, initial, replacement):
        field.fill(initial)
        self.page.keyboard.press("Tab")
        self.page.keyboard.press("Shift+Tab")
        expect(field).to_be_focused()
        self.page.keyboard.type(replacement)
        self.assertEqual(field.input_value(), replacement)

    def preview(self):
        self.page.locator("#nj-helper").click()
        self.page.locator("#nj-exemptions").fill("1000")
        self.page.locator("#nj-other").fill("2000")
        self.page.locator("#nj-property").fill("7000")

    def delete_units_digit(self, field):
        field.focus()
        for key in ["End", "ArrowLeft", "ArrowLeft", "ArrowLeft", "Backspace", "Tab"]:
            self.page.keyboard.press(key)
        self.assertEqual(field.input_value(), "5,000.00")

    def test_calculator_tab(self):
        income = self.calculator()
        self.replace_by_tab(income, "5000", "1")
        self.button("Calculate Tax").click()
        expect(self.summary).to_contain_text("$0.01")
        self.replace_by_tab(self.gross, "60000", "15000")

    def test_worksheet_tab(self):
        income = self.worksheet()
        self.replace_by_tab(income, "5000", "1")
        self.save("1")

    def test_applied_edit(self):
        income = self.calculator()
        self.preview()
        self.page.locator("#nj-apply").click()
        self.delete_units_digit(income)
        self.button("Calculate Tax").click()
        expect(self.summary).to_contain_text("$70.00")

    def test_restored_edit(self):
        self.worksheet()
        self.preview()
        self.page.locator("#nj-apply").click()
        saved = self.save("50,000.00")
        self.delete_units_digit(self.worksheet(saved))
        self.save("5000.00")
        self.button("Calculate estimate").click()
        expect(self.page.get_by_test_id("worksheet-total")).to_have_text("$70.00")

    def test_preview_and_result(self):
        self.calculator("2025").fill("40000")
        self.preview()
        self.button("Calculate Tax").click()
        expect(self.summary).to_contain_text("$717.50")
        expect(self.summary).to_contain_text("Based on $40,000.00 on line 42.")
        self.page.locator("#nj-apply").click()
        expect(self.summary).to_have_count(0)
        self.button("Calculate Tax").click()
        expect(self.summary).to_contain_text("$1,270.00")
        expect(self.summary).to_contain_text("Based on $50,000.00 on line 42.")
        self.assertTrue(self.page.evaluate("document.documentElement.scrollWidth <= innerWidth"))


if __name__ == "__main__":
    unittest.main()
