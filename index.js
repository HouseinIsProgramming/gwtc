#!/usr/bin/env node

const { program } = require('commander');
const { intro, outro, select, confirm, text, spinner, isCancel, cancel } = require('@clack/prompts');
const { execSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const pc = require('picocolors');

class GitWorktreeManager {
    constructor(aiDev = false) {
        this.aiDev = aiDev;
        this.timeout = aiDev ? 2000 : null; // 2 seconds for AI dev mode
    }

    // Check if we're in a git repository
    isGitRepo() {
        try {
            execSync('git rev-parse --git-dir', { stdio: 'ignore' });
            return true;
        } catch {
            return false;
        }
    }

    // Get the main git directory path
    getGitDir() {
        try {
            return execSync('git rev-parse --git-dir', { encoding: 'utf8' }).trim();
        } catch {
            return null;
        }
    }

    // Parse worktrees from git worktree list
    getWorktrees() {
        try {
            const output = execSync('git worktree list --porcelain', { encoding: 'utf8' });
            const worktrees = [];
            const lines = output.split('\n');

            let current = {};
            for (const line of lines) {
                if (line.startsWith('worktree ')) {
                    if (current.path) worktrees.push(current);
                    current = { path: line.substring(9) };
                } else if (line.startsWith('HEAD ')) {
                    current.head = line.substring(5);
                } else if (line.startsWith('branch ')) {
                    current.branch = line.substring(7);
                } else if (line === 'bare') {
                    current.bare = true;
                } else if (line === 'detached') {
                    current.detached = true;
                }
            }
            if (current.path) worktrees.push(current);

            return worktrees;
        } catch {
            return [];
        }
    }

    // Format worktree for display
    formatWorktree(worktree, index) {
        const name = path.basename(worktree.path);
        const branch = worktree.branch || worktree.head?.substring(0, 8) || 'unknown';
        const status = worktree.bare ? ' (bare)' : worktree.detached ? ' (detached)' : '';

        return {
            value: index,
            label: `${pc.cyan(name)} ${pc.dim('→')} ${pc.green(branch)}${pc.yellow(status)}`,
            hint: worktree.path
        };
    }

    // Add a new worktree
    async addWorktree() {
        const branchName = await text({
            message: 'Enter branch name for new worktree:',
            placeholder: 'feature/new-feature'
        });

        if (isCancel(branchName)) {
            cancel('Operation cancelled');
            return;
        }

        const worktreeName = await text({
            message: 'Enter worktree directory name:',
            placeholder: branchName.replace(/[^a-zA-Z0-9-_]/g, '-'),
            initialValue: branchName.replace(/[^a-zA-Z0-9-_]/g, '-')
        });

        if (isCancel(worktreeName)) {
            cancel('Operation cancelled');
            return;
        }

        const s = spinner();
        s.start('Creating worktree...');

        try {
            execSync(`git worktree add ../${worktreeName} ${branchName}`, { stdio: 'pipe' });
            s.stop('Worktree created successfully!');
        } catch (error) {
            s.stop('Failed to create worktree');
            console.error(pc.red(error.message));
        }
    }

    // Remove a worktree
    async removeWorktree(worktrees) {
        if (worktrees.length <= 1) {
            console.log(pc.yellow('Cannot remove the main worktree'));
            return;
        }

        const options = worktrees.map((wt, i) => this.formatWorktree(wt, i));

        const selected = await select({
            message: 'Select worktree to remove:',
            options
        });

        if (isCancel(selected)) {
            cancel('Operation cancelled');
            return;
        }

        const worktree = worktrees[selected];
        const confirmed = await confirm({
            message: `Remove worktree "${path.basename(worktree.path)}"?`
        });

        if (isCancel(confirmed) || !confirmed) {
            cancel('Operation cancelled');
            return;
        }

        const s = spinner();
        s.start('Removing worktree...');

        try {
            execSync(`git worktree remove "${worktree.path}"`, { stdio: 'pipe' });
            s.stop('Worktree removed successfully!');
        } catch (error) {
            s.stop('Failed to remove worktree');
            console.error(pc.red(error.message));
        }
    }

    // Main interactive menu
    async showMenu() {
        intro(pc.bgCyan(pc.black(' GWTC - Git Worktree Changer ')));

        if (!this.isGitRepo()) {
            outro(pc.red('Not in a git repository!'));
            process.exit(1);
        }

        const worktrees = this.getWorktrees();

        if (worktrees.length === 0) {
            const shouldCreate = await confirm({
                message: 'No worktrees found. Would you like to create one?'
            });

            if (isCancel(shouldCreate)) {
                cancel('Goodbye!');
                return;
            }

            if (shouldCreate) {
                await this.addWorktree();
            }
            outro('Done!');
            return;
        }

        // Create menu options
        const menuOptions = [
            ...worktrees.map((wt, i) => ({
                ...this.formatWorktree(wt, `switch-${i}`),
                value: `switch-${i}`
            })),
            { value: 'add', label: `${pc.green('+')} Add new worktree`, hint: 'Press "a"' },
            { value: 'remove', label: `${pc.red('-')} Remove worktree`, hint: 'Press "d"' },
            { value: 'quit', label: `${pc.dim('q')} Quit`, hint: 'Press "q"' }
        ];

        const action = await select({
            message: `Found ${worktrees.length} worktree(s). Choose an action:`,
            options: menuOptions
        });

        if (isCancel(action)) {
            cancel('Goodbye!');
            return;
        }

        // Handle actions
        if (action.startsWith('switch-')) {
            const index = parseInt(action.split('-')[1]);
            const worktree = worktrees[index];
            console.log(pc.green(`Switching to: ${worktree.path}`));
            // Note: Actual directory change would need to be handled by shell
            console.log(pc.dim(`Run: cd "${worktree.path}"`));
        } else if (action === 'add') {
            await this.addWorktree();
        } else if (action === 'remove') {
            await this.removeWorktree(worktrees);
        }

        outro('Done!');
    }

    // Auto-timeout for AI development
    startTimeout() {
        if (this.timeout) {
            setTimeout(() => {
                console.log(pc.yellow('\n[AI Dev Mode] Auto-exiting after timeout'));
                process.exit(0);
            }, this.timeout);
        }
    }
}

// CLI setup
program
    .name('gwtc')
    .description('Git Worktree Changer - Interactive CLI tool for managing git worktrees')
    .version('1.0.0')
    .option('-a, --aidev', 'AI development mode with shorter timeout')
    .action(async (options) => {
        const manager = new GitWorktreeManager(options.aidev);
        manager.startTimeout();
        await manager.showMenu();
    });

program.parse();