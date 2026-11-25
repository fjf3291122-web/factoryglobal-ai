import { useState } from 'react';
import { Plus, Trash2, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  MEMBER_ROLE_OPTIONS,
  addMember,
  deleteMember,
  listMembers,
  renameMember,
  setMemberRoles,
  type ITeamMember,
} from '@/lib/team';

/**
 * 成员名册：记名字和角色标签，不是登录账号。
 * 角色标签第一个当主职、往后当兼岗，可随时加可删；工作台按角色筛人靠的就是它。
 * 第二刀（接后端才做的权限体系）落地前，这里就是「谁参与了这个项目」的全部含义。
 */
export default function MembersDialog({
  open,
  onOpenChange,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onChanged?: () => void;
}) {
  const [members, setMembers] = useState(() => listMembers());
  const [newName, setNewName] = useState('');
  const [newRoles, setNewRoles] = useState<string[]>([]);
  const [roleEditId, setRoleEditId] = useState<string | null>(null);
  const [customRole, setCustomRole] = useState('');

  const refresh = () => {
    setMembers(listMembers());
    onChanged?.();
  };

  const submit = () => {
    if (!newName.trim()) return;
    const m = addMember(newName, newRoles);
    if (!m) {
      toast.error('名字不能空');
      return;
    }
    setNewName('');
    setNewRoles([]);
    refresh();
    toast.success(`已加入：${m.name}`);
  };

  const addRole = (m: ITeamMember, role: string) => {
    const trimmed = role.trim();
    if (!trimmed || m.roles.includes(trimmed)) return;
    setMemberRoles(m.id, [...m.roles, trimmed]);
    refresh();
  };

  const removeRole = (m: ITeamMember, role: string) => {
    setMemberRoles(
      m.id,
      m.roles.filter((r) => r !== role),
    );
    refresh();
  };

  const addCustom = (m: ITeamMember) => {
    const v = customRole.trim();
    if (!v) return;
    addRole(m, v);
    setCustomRole('');
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (v) setMembers(listMembers());
        else {
          setRoleEditId(null);
          setCustomRole('');
        }
      }}
    >
      <DialogContent className="max-w-[560px] max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="size-4" />
            成员名册
          </DialogTitle>
          <DialogDescription>
            只记名字和角色标签，不涉及账号和权限。第一个标签算主职，后面算兼岗，随时可加可删。最前面 4 位是站点自带的示例成员，任何人打开都看得到，只读。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-1">
          {members.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">还没人，先加第一个</p>
          ) : (
            members.map((m) => (
              <div key={m.id} className="rounded-lg border border-border/60 px-2.5 py-2 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="size-6 rounded-full bg-primary/10 text-primary text-[11px] flex items-center justify-center shrink-0">
                    {m.name.slice(0, 1)}
                  </span>
                  {m.isSample ? (
                    <div className="h-8 flex items-center gap-1.5 flex-1 min-w-0">
                      <span className="text-sm truncate">{m.name}</span>
                      <span className="h-5 px-1.5 rounded bg-muted/70 text-[10px] text-muted-foreground shrink-0">
                        示例
                      </span>
                    </div>
                  ) : (
                    <>
                      <Input
                        defaultValue={m.name}
                        className="h-8 text-sm"
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v && v !== m.name) {
                            renameMember(m.id, v);
                            refresh();
                          } else if (!v) {
                            e.target.value = m.name;
                          }
                        }}
                      />
                      <button
                        type="button"
                        title="从名册移除（他名下的任务会变成未指派）"
                        className="text-muted-foreground hover:text-destructive transition-colors shrink-0"
                        onClick={() => {
                          if (
                            !window.confirm(
                              `移除「${m.name}」？他名下的任务会变成「未指派」，任务本身不删。`,
                            )
                          )
                            return;
                          deleteMember(m.id);
                          refresh();
                        }}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap pl-8">
                  {m.roles.length === 0 ? (
                    <span className="text-[11px] text-muted-foreground">还没标角色</span>
                  ) : (
                    m.roles.map((r, i) => (
                      <span
                        key={r}
                        className={`h-6 pl-2 pr-1 rounded-full text-[11px] flex items-center gap-1 ${
                          i === 0 ? 'bg-primary/10 text-primary' : 'bg-muted/60 text-foreground'
                        }`}
                        title={i === 0 ? '主职' : '兼岗'}
                      >
                        {r}
                        {m.isSample ? null : (
                          <button
                            type="button"
                            className="text-muted-foreground hover:text-destructive transition-colors"
                            title={`去掉「${r}」`}
                            onClick={() => removeRole(m, r)}
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </span>
                    ))
                  )}
                  {m.isSample ? null : (
                    <button
                      type="button"
                      className="h-6 px-1.5 rounded-full border border-dashed border-border text-[11px] text-muted-foreground hover:text-foreground hover:border-primary/60 transition-colors flex items-center gap-0.5"
                      onClick={() => {
                        setRoleEditId(roleEditId === m.id ? null : m.id);
                        setCustomRole('');
                      }}
                    >
                      <Plus className="size-3" />
                      标签
                    </button>
                  )}
                </div>

                {roleEditId === m.id && !m.isSample && (
                  <div className="pl-8 space-y-1.5">
                    <div className="flex flex-wrap gap-1.5">
                      {MEMBER_ROLE_OPTIONS.filter((r) => !m.roles.includes(r)).map((r) => (
                        <button
                          key={r}
                          type="button"
                          className="h-6 px-2 rounded-full border border-border text-[11px] text-muted-foreground hover:border-primary/60 hover:text-foreground transition-colors"
                          onClick={() => addRole(m, r)}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={customRole}
                        className="h-7 text-xs"
                        placeholder="自己写一个角色，回车加入"
                        onChange={(e) => setCustomRole(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') addCustom(m);
                        }}
                      />
                      <Button size="sm" variant="outline" className="h-7 text-xs shrink-0" onClick={() => addCustom(m)}>
                        加入
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="space-y-2 pt-2 border-t border-border/60">
          <div className="flex items-center gap-2">
            <Input
              value={newName}
              placeholder="加个人：输入名字"
              className="h-9 text-sm"
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submit();
              }}
            />
            <Button size="sm" className="gap-1 shrink-0" onClick={submit}>
              <Plus className="size-3.5" />
              加入
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MEMBER_ROLE_OPTIONS.map((r) => {
              const on = newRoles.includes(r);
              return (
                <button
                  key={r}
                  type="button"
                  className={`h-6 px-2 rounded-full border text-[11px] transition-colors ${
                    on
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-muted-foreground hover:border-primary/50'
                  }`}
                  onClick={() =>
                    setNewRoles((ids) => (on ? ids.filter((x) => x !== r) : [...ids, r]))
                  }
                >
                  {r}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground">
            加人时可以顺手勾角色，也可以先空着；先勾的算主职。
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
