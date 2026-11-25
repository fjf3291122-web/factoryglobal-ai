import { useState } from 'react';
import { KeyRound, ShieldAlert, Plus, Pencil, Trash2, Copy, Eye, EyeOff, Lock, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  CREDENTIAL_PLATFORMS,
  TWO_FACTOR_OPTIONS,
  deleteCredential,
  listCredentials,
  upsertCredential,
  type ICredential,
} from '@/lib/accounts';

/**
 * 03 账号搭建与维护 · 登录凭据 tab
 *
 * 数据隔离约定（已按此实现，改动时不要破坏）：
 * 1. 凭据存独立 key（`factory_oversea_account_credentials`），不写进项目数据；
 * 2. 项目「复制全部 / 导出全部」与备份导出都不包含本 tab；
 * 3. AI 生成时的项目上下文注入不包含本 tab；
 * 4. 本 tab 不提供任何导出按钮——交接需要时手动抄或另走加密文件。
 */

type SecretMode = 'pointer' | 'plain';

type Draft = {
  platform: string;
  account: string;
  secretMode: SecretMode;
  secretValue: string;
  twoFactor: string;
  owner: string;
  note: string;
};

const emptyDraft = (): Draft => ({
  platform: '',
  account: '',
  secretMode: 'pointer',
  secretValue: '',
  twoFactor: '未定',
  owner: '',
  note: '',
});

export default function CredentialsTab({ projectId }: { projectId: string }) {
  const [rows, setRows] = useState<ICredential[]>(() => listCredentials(projectId));
  const [visible, setVisible] = useState<string[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);

  const refresh = () => setRows(listCredentials(projectId));

  const openCreate = () => {
    setEditingId(null);
    setDraft(emptyDraft());
    setFormOpen(true);
  };

  const openEdit = (row: ICredential) => {
    setEditingId(row.id);
    setDraft({
      platform: row.platform,
      account: row.account,
      secretMode: row.secretMode,
      secretValue: row.secretValue,
      twoFactor: row.twoFactor,
      owner: row.owner,
      note: row.note,
    });
    setFormOpen(true);
  };

  const save = () => {
    if (!draft.platform.trim()) {
      toast.error('先填平台');
      return;
    }
    if (!draft.account.trim()) {
      toast.error('先填登录账号');
      return;
    }
    upsertCredential({
      id: editingId || undefined,
      projectId,
      platform: draft.platform.trim(),
      account: draft.account.trim(),
      secretMode: draft.secretMode,
      secretValue: draft.secretValue.trim(),
      twoFactor: draft.twoFactor,
      owner: draft.owner.trim(),
      note: draft.note.trim(),
    });
    setFormOpen(false);
    refresh();
    toast.success(editingId ? '已更新凭据' : '已新增凭据');
  };

  const remove = (row: ICredential) => {
    if (!window.confirm(`删除「${row.platform} · ${row.account}」这条凭据？`)) return;
    deleteCredential(row.id);
    refresh();
    toast.success('已删除');
  };

  const copy = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success(`已复制${label}`))
      .catch(() => toast.error('复制失败，手动选中吧'));
  };

  const toggleVisible = (id: string) =>
    setVisible((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const plainCount = rows.filter((r) => r.secretMode === 'plain' && r.secretValue).length;

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-warning/40 bg-warning/5 px-4 py-3 flex items-start gap-2.5">
        <ShieldAlert className="size-4 text-warning shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground leading-relaxed">
          <p className="font-medium text-foreground/80 mb-1">卡密属敏感信息，默认只记「密码放在哪」</p>
          本 tab 的内容不进项目导出、不进备份文件、不拼进 AI 提示词，也不提供导出按钮。本机存储是明文的：选「只记位置」时页面里只出现你写的取密说明（如「老板的 1Password / 企业微信收藏」）；
          真选了「明文存本机」，那就是明文落在浏览器里，谁用这台电脑都能打开——只建议放测试号或一次性卡密。
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-start gap-3">
              <div className="size-9 rounded-lg bg-muted/70 text-foreground/70 flex items-center justify-center shrink-0">
                <KeyRound className="size-4" />
              </div>
              <div>
                <CardTitle className="text-base">登录凭据</CardTitle>
                <CardDescription className="mt-1">
                  按平台归类，密码默认打码显示 · 共 {rows.length} 条
                  {plainCount > 0 && <span className="text-warning">（其中 {plainCount} 条明文存本机）</span>}
                </CardDescription>
              </div>
            </div>
            <Button size="sm" className="gap-1.5" onClick={openCreate}>
              <Plus className="size-3.5" />
              新增凭据
            </Button>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="rounded-lg border border-border/60 overflow-x-auto">
            <Table className="min-w-[820px]">
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead className="text-xs whitespace-nowrap">平台</TableHead>
                  <TableHead className="text-xs whitespace-nowrap">登录账号</TableHead>
                  <TableHead className="text-xs whitespace-nowrap">密码 / 取密位置</TableHead>
                  <TableHead className="text-xs whitespace-nowrap">二次验证</TableHead>
                  <TableHead className="text-xs whitespace-nowrap">负责人</TableHead>
                  <TableHead className="text-xs whitespace-nowrap">备注</TableHead>
                  <TableHead className="text-xs whitespace-nowrap">更新时间</TableHead>
                  <TableHead className="text-xs whitespace-nowrap text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-10">
                      <div className="flex flex-col items-center gap-2 text-center">
                        <KeyRound className="size-6 text-muted-foreground/50" />
                        <p className="text-sm text-muted-foreground">还没有录凭据</p>
                        <p className="text-xs text-muted-foreground/80">
                          建议先只记「登录账号 + 取密位置」，等交接加密方案定了再考虑明文
                        </p>
                        <Button size="sm" variant="outline" className="mt-1 gap-1.5" onClick={openCreate}>
                          <Plus className="size-3.5" />
                          新增凭据
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => {
                    const isPlain = row.secretMode === 'plain';
                    const shown = visible.includes(row.id);
                    const display = !row.secretValue
                      ? '—'
                      : isPlain
                        ? shown
                          ? row.secretValue
                          : '••••••••'
                        : row.secretValue;
                    return (
                      <TableRow key={row.id}>
                        <TableCell className="text-xs whitespace-nowrap">
                          <Badge variant="outline" className="text-[11px]">
                            {row.platform}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="flex items-center gap-1">
                            <span className="font-mono">{row.account}</span>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1 text-muted-foreground"
                              title="复制账号"
                              onClick={() => copy(row.account, '账号')}
                            >
                              <Copy className="size-3" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs min-w-[190px] align-top whitespace-normal break-words">
                          <div className="flex items-start gap-1">
                            {isPlain ? (
                              <Lock className="size-3 text-warning shrink-0 mt-0.5" />
                            ) : (
                              <MapPin className="size-3 text-muted-foreground shrink-0 mt-0.5" />
                            )}
                            <span
                              className={`min-w-0 whitespace-normal break-words ${
                                isPlain ? 'font-mono' : 'text-muted-foreground'
                              }`}
                            >
                              {display}
                            </span>
                            {isPlain && row.secretValue && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-1 text-muted-foreground shrink-0"
                                title={shown ? '隐藏' : '显示'}
                                onClick={() => toggleVisible(row.id)}
                              >
                                {shown ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                              </Button>
                            )}
                            {!isPlain && row.secretValue && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-1 text-muted-foreground shrink-0"
                                title="复制取密说明"
                                onClick={() => copy(row.secretValue, '取密说明')}
                              >
                                <Copy className="size-3" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap text-muted-foreground">{row.twoFactor}</TableCell>
                        <TableCell className="text-xs whitespace-nowrap text-muted-foreground">{row.owner || '—'}</TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[180px] truncate">{row.note || '—'}</TableCell>
                        <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                          {new Date(row.updatedAt).toLocaleDateString('zh-CN')}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-0.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-1.5 text-muted-foreground"
                              title="编辑"
                              onClick={() => openEdit(row)}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-1.5 text-muted-foreground hover:text-destructive"
                              title="删除"
                              onClick={() => remove(row)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">怎么用这块</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <ul className="space-y-2">
            {[
              '按平台归类：LinkedIn / Instagram / TikTok / YouTube / 独立站后台 / Google Ads / 企业邮箱 / WhatsApp',
              '每条记录：平台、登录账号、密码或取密位置、二次验证方式、负责人、备注',
              '密码默认打码，点眼睛才显示；账号与取密说明可一键复制',
              '刻意不提供导出：交接要凭据时，手动抄或在系统外单独给加密文件',
            ].map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm leading-relaxed">
                <span className="size-1.5 rounded-full bg-primary shrink-0 mt-1.5" />
                <span className="text-foreground/90">{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {formOpen && (
        <Dialog open onOpenChange={(open) => !open && setFormOpen(false)}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>{editingId ? '编辑凭据' : '新增凭据'}</DialogTitle>
              <DialogDescription>
                默认「只记位置」：这里只存你写的取密说明，不在本机留密码本体。
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3.5">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">平台 *</Label>
                  <Input
                    value={draft.platform}
                    list="credential-platform-options"
                    placeholder="LinkedIn / 独立站后台…"
                    onChange={(e) => setDraft((d) => ({ ...d, platform: e.target.value }))}
                  />
                  <datalist id="credential-platform-options">
                    {CREDENTIAL_PLATFORMS.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">登录账号 *</Label>
                  <Input
                    value={draft.account}
                    placeholder="登录邮箱 / 子账号"
                    onChange={(e) => setDraft((d) => ({ ...d, account: e.target.value }))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">记录方式</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, secretMode: 'pointer' }))}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      draft.secretMode === 'pointer'
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:border-border/80'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-medium">
                      <MapPin className="size-3.5" />
                      只记位置
                    </span>
                    <span className="block text-[11px] text-muted-foreground mt-0.5">推荐：写密码放在哪</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, secretMode: 'plain' }))}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      draft.secretMode === 'plain'
                        ? 'border-warning bg-warning/5'
                        : 'border-border hover:border-border/80'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-medium">
                      <Lock className="size-3.5" />
                      明文存本机
                    </span>
                    <span className="block text-[11px] text-muted-foreground mt-0.5">风险自担，建议只放测试号</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{draft.secretMode === 'pointer' ? '取密位置说明' : '密码 / 卡密'}</Label>
                <Textarea
                  value={draft.secretValue}
                  placeholder={
                    draft.secretMode === 'pointer'
                      ? '例：老板的 1Password「公司-海外账号」库；或企业微信收藏里搜「TikTok 密码」'
                      : '例：测试号密码，或平台授权卡密'
                  }
                  className="min-h-[64px] text-sm"
                  onChange={(e) => setDraft((d) => ({ ...d, secretValue: e.target.value }))}
                />
                <p className="text-[11px] text-muted-foreground">
                  {draft.secretMode === 'pointer'
                    ? '这段会以普通文字显示在表格里，方便同事按图索骥。'
                    : '这段会打码显示、点眼睛才露出，但存储本身是明文的。'}
                </p>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">二次验证</Label>
                  <select
                    value={draft.twoFactor}
                    onChange={(e) => setDraft((d) => ({ ...d, twoFactor: e.target.value }))}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {TWO_FACTOR_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">负责人</Label>
                  <Input
                    value={draft.owner}
                    placeholder="谁在管"
                    onChange={(e) => setDraft((d) => ({ ...d, owner: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">备注</Label>
                  <Input
                    value={draft.note}
                    placeholder="授权范围 / 到期时间"
                    onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button variant="ghost" onClick={() => setFormOpen(false)}>
                  取消
                </Button>
                <Button onClick={save}>{editingId ? '保存修改' : '保存'}</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
