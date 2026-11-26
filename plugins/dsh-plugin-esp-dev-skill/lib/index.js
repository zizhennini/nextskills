/**
 * dsh-plugin-esp-dev-skill — 插件宿主入口（预构建）
 *
 * 基于 Cordis 架构的 DeepSeek Harness 插件。
 * 注册 esp-dev-skill 技能目录到 DSH 技能系统，
 * 使 AI Agent 可通过 /skills 命令使用 ESP 全生态开发知识。
 */
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export const name = 'esp-dev-skill';

export const inject = ['skills'];

export function apply(ctx, config = {}) {
  const skillsDir = resolve(__dirname, '..', 'skills');

  // 注册本地技能目录到技能文件系统提供者
  if (ctx.skills?.addSource) {
    ctx.skills.addSource(skillsDir);
    ctx.logger('esp-dev-skill').info(
      `[ESP Dev Skill] 技能目录已注册: ${skillsDir}`
    );
  }

  ctx.logger('esp-dev-skill').info(
    '[ESP Dev Skill] 插件已加载 — 覆盖 41 个 ESP 仓库、554 个场景 recipe'
  );
}
