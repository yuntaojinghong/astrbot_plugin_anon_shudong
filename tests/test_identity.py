"""匿名身份管理回归。独立进程运行。"""
import os
import runpy
import unittest
from pathlib import Path

root = Path(__file__).resolve().parents[1]
os.chdir(root)
stub = runpy.run_path(str(root / "tests/test_logic.py"))
FakeEvent = stub["FakeEvent"]


class IdentityTests(unittest.IsolatedAsyncioTestCase):
    async def message(self, sender, text, **kw):
        event = FakeEvent(text, sender=sender, **kw)
        return await stub["collect"](self.plugin.on_message(event))

    async def prepare(self, target):
        stub["KV_STORE"].clear()
        self.plugin, self.context = stub["make_plugin"]({
            "user_target_rules": f"a:111;b:{target}",
            "auto_detect_groups": False,
            "nicknames": "番茄",
        })
        for sender in ("a", "b"):
            await self.message(sender, "开启匿名模式")
        self.context.sent.clear()

    async def ban(self, nickname):
        await self.message("admin", "永久禁用 " + nickname, role="admin",
                           private=False, group="111")

    async def test_panel_privacy_and_rollback(self):
        await self.prepare("222")
        class Config(dict):
            def save_config(self):
                if self.get("enabled") is False:
                    raise OSError("read-only")

        host = Config(enabled=True)
        self.plugin._host_config = host
        snap = self.plugin._panel_snapshot()
        self.assertEqual(snap["user_rules"], 2)
        self.assertNotIn("111", str(snap))
        self.assertNotIn("222", str(snap))
        self.assertNotIn("nicknames", snap["config"])
        self.plugin._apply_panel({"max_msg_len": 400})
        self.assertEqual(self.plugin._cfg_int("max_msg_len"), 400)
        with self.assertRaises(ValueError):
            self.plugin._apply_panel({"user_target_rules": "a:333"})
        with self.assertRaises(OSError):
            self.plugin._apply_panel({"enabled": False})
        self.assertTrue(host["enabled"] and self.plugin._cfg_bool("enabled"))

    async def test_dashboard_routes(self):
        import sys
        from types import SimpleNamespace
        from unittest.mock import AsyncMock, patch

        class Config(dict):
            def save_config(self):
                self.saved = True

        await self.prepare("222")
        cfg = self.plugin._host_config = Config()
        routes = {}
        def register(path, endpoint, methods, desc):
            routes[path, methods[0]] = endpoint

        self.context.register_web_api = register
        web = SimpleNamespace(
            request=SimpleNamespace(json=AsyncMock(return_value={"allow_image_relay": False})),
            json_response=lambda x: x, error_response=lambda x, status_code: {"error": x})
        with patch.dict(sys.modules, {"astrbot.api.web": web}):
            await self.plugin.initialize()
        for n in (1, 2):
            url = "/astrbot_plugin_anon_shudong" * n + "/panel"
            data = await routes[url, "GET"]()
            self.assertEqual(data["sessions"], 2)
            self.assertNotIn("111", str(data))
        data = await routes[url, "POST"]()
        self.assertTrue(cfg.saved)
        self.assertFalse(data["config"]["allow_image_relay"])

        route = url.replace("/panel", "/settings")
        settings = await routes[route, "GET"]()
        self.assertEqual(set(settings["fields"]), set(self.plugin._default_config()))
        self.assertIn("111", settings["fields"]["user_target_rules"]["value"])
        web.request.json.return_value = {"user_target_rules": "a:333", "max_images": 2}
        result = await routes[route, "POST"]()
        self.assertNotIn("333", str(result))
        self.assertEqual(cfg["user_target_rules"], "a:333")
        self.assertEqual(self.plugin._cfg_int("max_images"), 2)

    async def test_word_upload_and_save_failure(self):
        import tempfile
        from pathlib import Path

        class Config(dict):
            fail = False
            def save_config(self):
                return not self.fail

        await self.prepare("222")
        cfg = self.plugin._host_config = Config()
        with tempfile.TemporaryDirectory() as temp:
            self.plugin._file_root = lambda: Path(temp)
            save = self.plugin._apply_settings
            for bad in ({"bad_words_file": "../x"}, {"unknown": 1}, {"max_images": True},
                        {"review_words_file": {"text": "# comment"}}):
                with self.assertRaises(ValueError):
                    save(bad)
            save({"bad_words_file": {"text": "test, example"}})
            self.assertEqual(self.plugin._words_from_config_files("bad_words_file"), ["test","example"])
            cfg.fail = True
            with self.assertRaises(OSError):
                save({"bad_words_file": {"text": "changed"}, "enabled": False})
            self.assertEqual(len(list(Path(temp).rglob("*.txt"))), 1)
            self.assertTrue(self.plugin._cfg_bool("enabled"))
            self.assertNotIn("enabled", cfg)
            cfg.fail = False
            save({"bad_words_file": None})
            self.assertFalse(list(Path(temp).rglob("*.txt")))

    async def test_retry_kv(self):
        from unittest.mock import AsyncMock
        self.plugin, _ = stub["make_plugin"]({})
        original = self.plugin.get_kv_data
        self.plugin.get_kv_data = AsyncMock(side_effect=OSError())
        self.plugin.put_kv_data = AsyncMock()
        await self.plugin._ensure_kv_loaded()
        await self.plugin._save_sessions()
        self.plugin.put_kv_data.assert_not_called()
        self.plugin.get_kv_data = original
        await self.plugin._ensure_kv_loaded()
        self.assertTrue(self.plugin._kv_loaded)

    async def test_02_same_name_in_separate_groups(self):
        await self.prepare("222")
        await self.ban("番茄")
        await self.message("b", "来自第二个群的消息")
        self.assertEqual(len(self.context.sent), 1, "另一群的同名用户应仍可发言")
        await self.message("a", "来自第一个群的消息")
        self.assertEqual(len(self.context.sent), 1, "被禁用者不能发言")

    async def test_03_numeric_suffix(self):
        await self.prepare("111")
        self.assertEqual(self.plugin.user_nicknames["qq:b|g:111"], "番茄2")
        await self.ban("番茄2")
        await self.message("a", "原昵称用户的消息")
        self.assertEqual(len(self.context.sent), 1, "禁用番茄2不应影响番茄")
        await self.message("b", "编号用户的消息")
        self.assertEqual(len(self.context.sent), 1, "番茄2应已被禁用")


    async def test_private_ambiguity_and_restore(self):
        await self.prepare("222")
        reply = await self.message("admin", "永久禁用 番茄", role="admin")
        self.assertIn("重名", reply[0])
        self.assertFalse(self.plugin.banned)
        await self.ban("番茄")
        self.plugin, self.context = stub["make_plugin"]({"user_target_rules": "a:111;b:222"})
        await self.message("a", "重启后仍拦截")
        await self.message("b", "不误伤另一群")
        self.assertEqual(len(self.context.sent), 1)

    async def test_legacy_migration(self):
        stub["KV_STORE"].clear()
        self.plugin, _ = stub["make_plugin"]()
        await self.plugin.put_kv_data("user_nicknames", {
            "qq:a|g:1": "甲", "qq:b|g:2": "甲", "qq:c|g:3": "乙",
        })
        await self.plugin.put_kv_data("banned", ["甲", "乙"])
        await self.plugin._ensure_kv_loaded()
        self.assertEqual(self.plugin.banned, ["qq:c"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
