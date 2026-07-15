#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { execa } from 'execa';
import * as p from '@clack/prompts';
import color from 'picocolors';

const repoMap: Record<string, { url: string; subdirectory?: string }> = {
  none: { url: 'https://github.com/hasanirogers/lasz.git', subdirectory: 'apps/supabase' },
  supabase: { url: 'https://github.com/hasanirogers/lasz.git', subdirectory: 'apps/supabase' },
  woocommerce: { url: 'https://github.com/hasanirogers/lasz.git', subdirectory: 'apps/woocommerce' }
};

const systems = [
  { value: 'none', label: 'No system integration' },
  { value: 'supabase', label: 'Superbase' },
  { value: 'woocommerce', label: 'WooCommerce' }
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
      system: () =>
        p.select({
          message: 'Pick a system',
          options: systems,
        }),
      // Conditionally ask for Supabase credentials
      supabaseProjectID: ({ results }) =>
          results.system === 'supabase'
            ? p.text({
                message: 'Enter your Supabase Project ID:',
              })
            : Promise.resolve(undefined),
        supabaseAnonKey: ({ results }) =>
          results.system === 'supabase'
            ? p.text({
                message: 'Enter your Supabase Anon key:',
              })
            : Promise.resolve(undefined),
        supabaseServiceRoleKey: ({ results }) =>
          results.system === 'supabase'
            ? p.text({
                message: 'Enter your Supabase Service Role Key:',
              })
            : Promise.resolve(undefined),
        // Conditionally ask for WooCommerce credentials
        apiURL: ({ results }) =>
          results.system === 'woocommerce'
            ? p.text({
                message: 'Enter your WooCommerce API URL:',
                placeholder: 'https://apiwoocommerce.belasz.dev',
                defaultValue: 'https://apiwoocommerce.belasz.dev',
              })
            : Promise.resolve(undefined),
        stripeKey: ({ results }) =>
          results.system === 'woocommerce'
            ? p.text({
                message: 'Enter your public Stripe Key:',
              })
            : Promise.resolve(undefined),
        senderKey: ({ results }) =>
          results.system === 'woocommerce'
            ? p.text({
                message: 'Enter your private Sender key:',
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
  const repoConfig = repoMap[project.system as keyof typeof repoMap];
  const repoUrl = repoConfig.url;

  // Check if directory already exists
  if (fs.existsSync(root)) {
    const shouldContinue = await p.confirm({
      message: `Directory ${project.path} already exists. Overwrite?`,
    });
    if (!shouldContinue) {
      p.cancel('Operation cancelled.');
      process.exit(0);
    }
    fs.rmSync(root, { recursive: true, force: true });
  }

  s.start(`Cloning ${project.system} template...`);

  try {
    // 1. Clone
    await execa('git', ['clone', '--depth', '1', repoUrl, root]);

    // 2. If subdirectory specified, move its contents to root and delete rest
    if (repoConfig.subdirectory) {
      const subDir = path.join(root, repoConfig.subdirectory);
      const files = fs.readdirSync(subDir);
      for (const file of files) {
        fs.renameSync(path.join(subDir, file), path.join(root, file));
      }
      // Delete everything except the moved files
      const rootFiles = fs.readdirSync(root);
      for (const file of rootFiles) {
        const filePath = path.join(root, file);
        // Skip files that were moved from subdirectory
        if (!files.includes(file)) {
          fs.rmSync(filePath, { recursive: true, force: true });
        }
      }
    }

    // 2. Cleanup Git
    const gitFolder = path.join(root, '.git');
    if (fs.existsSync(gitFolder)) {
      fs.rmSync(gitFolder, { recursive: true, force: true });
    }

    // 3. Generate .env files
    if (project.system === 'supabase') {
      const envContent = [
        `SUPABASE_PROJECT_ID=${project.supabaseProjectID || ''}`,
        `SUPABASE_ANON_KEY=${project.supabaseAnonKey || ''}`,
        `SUPABASE_SERVICE_ROLE_KEY=${project.supabaseServiceRoleKey || ''}`,
      ].join('\n');

      fs.writeFileSync(path.join(root, '.env'), envContent);
    }

    if (project.system === 'woocommerce') {
      const envContent = [
        `PUBLIC_API_URL=${project.apiURL || ''}`,
        `PUBLIC_STRIPE_KEY=${project.stripeKey || ''}`,
        `SENDER_API_KEY=${project.senderKey || ''}`,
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

    p.outro(`Be lazy my friend and go build ${color.magenta(project.system)}!`);
  } catch (err) {
    s.stop(color.red('Uh oh. We ran into an issue scaffolding the project.'));
    console.error(err);
    process.exit(1);
  }
}

init();
