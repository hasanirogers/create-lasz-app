#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { execa } from 'execa';
import * as p from '@clack/prompts';
import color from 'picocolors';

const repoMap: Record<string, string> = {
  todo: 'https://github.com/hasanirogers/lasz-todo.git',
  supabase: 'https://github.com/hasanirogers/lasz-todo.git',
};

const flavors = [
  { value: 'todo', label: 'Todo' },
  { value: 'supabase', label: 'Todo (with Supabase configured)' },
];

async function init() {
  p.intro(`${color.bgCyan(color.black(' create-lasz-app '))}`);

  const project = await p.group(
    {
      path: () =>
        p.text({
          message: 'Where should we create your project?',
          placeholder: './my-cool-app',
          validate: (value) => {
            if (!value) return 'Please enter a path';
          },
        }),
      flavor: () =>
        p.select({
          message: 'Pick a flavor',
          options: flavors,
        }),
      // Conditionally ask for Supabase credentials
     supabaseProjectID: ({ results }) =>
        results.flavor === 'supabase'
          ? p.text({
              message: 'Enter your Supabase Project ID:',
            })
          : Promise.resolve(undefined),
      supabaseAnonKey: ({ results }) =>
        results.flavor === 'supabase'
          ? p.text({
              message: 'Enter your Supabase Anon key:',
            })
          : Promise.resolve(undefined),
      supabaseServiceRoleKey: ({ results }) =>
        results.flavor === 'supabase'
          ? p.text({
              message: 'Enter your Supabase Service Role Key:',
            })
          : Promise.resolve(undefined),
    },
    {
      onCancel: () => {
        p.cancel('Operation cancelled.');
        process.exit(0);
      },
    }
  );

  const s = p.spinner();
  const root = path.resolve(process.cwd(), project.path);
  const repoUrl = repoMap[project.flavor as keyof typeof repoMap];

  s.start(`Cloning ${project.flavor} template...`);

  try {
    // 1. Clone
    await execa('git', ['clone', '--depth', '1', repoUrl, root]);

    // 2. Cleanup Git
    const gitFolder = path.join(root, '.git');
    if (fs.existsSync(gitFolder)) {
      fs.rmSync(gitFolder, { recursive: true, force: true });
    }

    // 3. Generate .env file for Supabase
    if (project.flavor === 'supabase') {
      const envContent = [
        `SUPABASE_PROJECT_ID=${project.supabaseProjectID || ''}`,
        `SUPABASE_ANON_KEY=${project.supabaseAnonKey || ''}`,
        `SUPABASE_SERVICE_ROLE_KEY=${project.supabaseServiceRoleKey || ''}`,
      ].join('\n');

      fs.writeFileSync(path.join(root, '.env'), envContent);
    }

    // 4. Update package.json name
    const pkgPath = path.join(root, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      pkg.name = path.basename(root);
      fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));
    }

    s.stop(color.green('Project created!'));

    p.note(
      `${color.cyan(`cd ${project.path}`)}\n${color.cyan('npm install')}\n${color.cyan('npm run dev')}`,
      'Next steps:'
    );

    p.outro(`Be lazy my friend and go build ${color.magenta(project.flavor)}!`);
  } catch (err) {
    s.stop(color.red('Uh oh. We ran into an issue scaffolding the project.'));
    console.error(err);
    process.exit(1);
  }
}

init();
