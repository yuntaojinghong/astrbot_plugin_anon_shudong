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
