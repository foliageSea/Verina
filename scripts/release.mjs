import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    stdio: 'inherit',
    ...options
  })
}

function capture(command, args) {
  return execFileSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  }).trim()
}

function main() {
  const rawInput = process.argv[2]?.trim()
  if (!rawInput) {
    console.error('用法: pnpm release <version>  (例如: pnpm release 1.0.0 或 pnpm release v1.0.0)')
    process.exit(1)
  }

  const version = rawInput.replace(/^v/i, '')
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
    console.error(`无效的版本号: ${rawInput}，请使用 semver 格式（例如 1.0.0）`)
    process.exit(1)
  }
  const tag = `v${version}`

  // 1. 检查工作区是否干净
  const status = capture('git', ['status', '--porcelain'])
  if (status) {
    console.error('当前 Git 工作区有未提交的变更，请先提交或暂存后再发版：\n' + status)
    process.exit(1)
  }

  // 2. 检查 tag 是否已存在
  const existingLocalTag = capture('git', ['tag', '-l', tag])
  if (existingLocalTag === tag) {
    console.error(`本地标签 ${tag} 已存在，请更换版本号`)
    process.exit(1)
  }

  // 3. 检查 gh CLI 登录状态
  try {
    capture('gh', ['auth', 'status'])
  } catch {
    console.error('未检测到已登录的 GitHub CLI (gh)，请先执行 gh auth login')
    process.exit(1)
  }

  // 4. 同步更新 package.json 版本号
  const pkgPath = resolve(process.cwd(), 'package.json')
  const pkgRaw = readFileSync(pkgPath, 'utf8')
  const pkg = JSON.parse(pkgRaw)
  const prevVersion = pkg.version
  const branch = capture('git', ['rev-parse', '--abbrev-ref', 'HEAD'])

  if (prevVersion !== version) {
    pkg.version = version
    const eol = pkgRaw.includes('\r\n') ? '\r\n' : '\n'
    const nextContent = JSON.stringify(pkg, null, 2).replace(/\n/g, eol) + eol
    writeFileSync(pkgPath, nextContent, 'utf8')
    console.log(`已将 package.json 版本号从 ${prevVersion} 更新为 ${version}`)

    run('git', ['add', 'package.json'])
    run('git', ['commit', '-m', `chore(release): ${tag}`])
  } else {
    console.log(`package.json 版本号已是 ${version}，跳过版本提交`)
  }

  // 5. 创建并推送标签与分支
  console.log(`创建标签 ${tag} 并推送至 origin/${branch}...`)
  run('git', ['tag', '-a', tag, '-m', `Release ${tag}`])
  run('git', ['push', 'origin', branch])
  run('git', ['push', 'origin', tag])

  // 6. 创建 GitHub Release（自动触发 release.yml 构建并上传 Windows 安装包）
  console.log(`正在创建 GitHub Release ${tag}...`)
  run('gh', ['release', 'create', tag, '--title', `Verina ${tag}`, '--generate-notes'])

  console.log(`\n发版完成: ${tag}，GitHub Actions 将自动构建并上传 Windows 安装包至该 Release。`)
}

main()
