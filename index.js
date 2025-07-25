#!/usr/bin/env node

const { program } = require('commander');
const { intro, outro, select, confirm, text, spinner, isCancel, cancel } = require('@clack/prompts');
const { execSync } = require('child_process');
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

    // Wait for user to press any key
    async waitForKeyPress(message = 'Press any key to continue...') {
        if (!process.stdin.isTTY) return;

        console.log(pc.dim(`\n${message}`));

        return new Promise((resolve) => {
            process.stdin.setRawMode(true);
            process.stdin.resume();
            process.stdin.setEncoding('utf8');

            const handleKey = () => {
                process.stdin.setRawMode(false);
                process.stdin.removeListener('data', handleKey);
                process.stdin.pause();
                resolve();
            };

            process.stdin.on('data', handleKey);
        });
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
            console.error(pc.red('\nError: ' + error.message));
            await this.waitForKeyPress('Press any key to continue...');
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
            console.error(pc.red('\nError: ' + error.message));
            await this.waitForKeyPress('Press any key to continue...');
        }
    }

    // Custom interactive menu with vim-style navigation
    async showCustomMenu(worktrees) {
        let selectedIndex = 0;
        const totalItems = worktrees.length;

        const displayMenu = () => {
            // Clear screen and move cursor to top
            process.stdout.write('\x1b[2J\x1b[H');

            console.log(pc.bgCyan(pc.black(' GWTC - Git Worktree Changer ')));
            console.log(pc.dim('Navigation: ↑/k ↓/j | Actions: a=add, d=remove, Enter/Space=switch, q=quit\n'));
            console.log(`Found ${totalItems} worktree(s):\n`);

            // Display worktrees
            worktrees.forEach((wt, i) => {
                const name = path.basename(wt.path);
                const branch = wt.branch || wt.head?.substring(0, 8) || 'unknown';
                const status = wt.bare ? ' (bare)' : wt.detached ? ' (detached)' : '';

                const prefix = i === selectedIndex ? pc.green('●') : pc.dim('○');
                const label = `${pc.cyan(name)} ${pc.dim('→')} ${pc.green(branch)}${pc.yellow(status)}`;
                const hint = pc.dim(` (${wt.path})`);

                console.log(`  ${prefix} ${label}${hint}`);
            });

            console.log('\n' + pc.dim('Actions:'));
            console.log(`  ${pc.green('a')} Add new worktree`);
            console.log(`  ${pc.red('d')} Remove worktree`);
            console.log(`  ${pc.dim('q')} Quit`);
        };

        return new Promise((resolve) => {
            // Check if stdin is a TTY (interactive terminal)
            if (!process.stdin.isTTY) {
                // Fallback to first worktree if not interactive
                resolve('switch-0');
                return;
            }

            // Set up raw mode for key capture
            process.stdin.setRawMode(true);
            process.stdin.resume();
            process.stdin.setEncoding('utf8');

            displayMenu();

            const cleanup = () => {
                process.stdin.setRawMode(false);
                process.stdin.removeListener('data', handleKey);
                process.stdin.pause();
            };

            const handleKey = (key) => {
                switch (key) {
                    case '\u0003': // Ctrl+C
                    case 'q':
                        cleanup();
                        resolve('quit');
                        break;

                    case '\u001b[A': // Up arrow
                    case 'k':
                        selectedIndex = selectedIndex > 0 ? selectedIndex - 1 : totalItems - 1;
                        displayMenu();
                        break;

                    case '\u001b[B': // Down arrow
                    case 'j':
                        selectedIndex = selectedIndex < totalItems - 1 ? selectedIndex + 1 : 0;
                        displayMenu();
                        break;

                    case '\r': // Enter
                    case ' ': // Space
                        cleanup();
                        resolve(`switch-${selectedIndex}`);
                        break;

                    case 'a':
                        cleanup();
                        resolve('add');
                        break;

                    case 'd':
                        cleanup();
                        resolve('remove');
                        break;
                }
            };

            process.stdin.on('data', handleKey);

            // Auto-timeout for AI dev mode
            if (this.aiDev) {
                setTimeout(() => {
                    cleanup();
                    resolve('quit');
                }, this.timeout);
            }
        });
    }

    // Main interactive menu with vim-style navigation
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

        const action = await this.showCustomMenu(worktrees);

        // Handle actions
        if (action === 'quit') {
            outro('Goodbye!');
            process.exit(0);
        } else if (action.startsWith('switch-')) {
            const index = parseInt(action.split('-')[1]);
            const worktree = worktrees[index];
            console.log(pc.green(`\nTo switch to this worktree, run:`));
            console.log(pc.cyan(`cd "${worktree.path}"`));
            outro('Done!');
            process.exit(0);
        } else if (action === 'add') {
            await this.addWorktree();
            // Show menu again after adding
            if (!this.aiDev) {
                setTimeout(() => this.showMenu(), 1000);
                return;
            }
        } else if (action === 'remove') {
            await this.removeWorktree(worktrees);
            // Show menu again after removing  
            if (!this.aiDev) {
                setTimeout(() => this.showMenu(), 1000);
                return;
            }
        }

        outro('Done!');
        process.exit(0);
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