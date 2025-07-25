# GWTC - Git Worktree Changer

An interactive CLI tool for managing git worktrees with vim-style navigation and intuitive controls.

## Features

- **Interactive worktree browsing** - View all available worktrees in your project
- **Vim-style navigation** - Use `hjkl` or arrow keys to navigate
- **Quick actions** - Add (`a`), remove (`d`), switch (Enter/Space), quit (`q`)
- **Smart detection** - Automatically detects if your project has worktrees
- **No build step** - Pure JavaScript, runs immediately with Node.js
- **Custom key bindings** - Direct key actions without menu navigation

## Installation

```bash
# Clone or download the project
git clone <your-repo-url>
cd gwtc

# Install dependencies
npm install

# Make executable (optional)
chmod +x index.js
```

## Usage

### Basic Usage
```bash
# Run the tool
node index.js

# OR if made executable
./index.js
```

### Development Mode
```bash
# AI development mode with auto-timeout (useful for testing)
node index.js --aidev
```

## Navigation

- **↑/k, ↓/j** - Navigate up/down through worktrees
- **Enter/Space** - Switch to selected worktree (shows cd command)
- **a** - Add new worktree (works from any position)
- **d** - Remove existing worktree (works from any position)
- **q** - Quit the application
- **Ctrl+C** - Force quit

## How It Works

The tool uses `git worktree list --porcelain` to detect and parse existing worktrees in your repository. It provides:

1. **Worktree Detection** - Scans your git repository for existing worktrees
2. **Interactive Menu** - Shows all worktrees with their branches and paths
3. **Worktree Management** - Add new worktrees or remove existing ones
4. **Path Display** - Shows the exact `cd` command to switch directories

## Example Workflow

1. Run `gwtc` in your git repository
2. See all available worktrees listed with their branches
3. Use arrow keys or `j/k` to navigate between worktrees
4. Press `a` anywhere to add a new worktree for a feature branch
5. Press Enter or Space on a worktree to get the `cd` command
6. Press `d` to remove worktrees you no longer need

## Key Features

### Vim-Style Navigation
- `j/k` or arrow keys for navigation
- Direct action keys (`a`, `d`, `q`) work from anywhere
- Space bar acts as Enter for selection

### Smart Worktree Detection
- Automatically parses git worktree information
- Shows branch names, paths, and status (bare/detached)
- Handles edge cases like detached HEAD states

### User-Friendly Interface
- Clear visual indicators for selected items
- Color-coded output for better readability
- Helpful navigation hints displayed at the top

## Requirements

- Node.js (any recent version)
- Git repository with worktree support
- Terminal that supports interactive prompts and raw mode

## Dependencies

- `@clack/prompts` - Interactive CLI prompts (for text input)
- `commander` - Command-line argument parsing
- `picocolors` - Terminal colors
- `readline` - Terminal input handling

## Notes

- The tool shows the `cd` command rather than changing directories directly (shell limitation)
- Supports all standard git worktree operations
- Works with detached HEAD states and bare repositories
- Includes safety checks to prevent removing the main worktree
- Gracefully handles non-TTY environments (pipes, scripts)

## Development

To test the tool during development:

```bash
# Quick test with auto-timeout
node index.js --aidev
```

This mode automatically exits after 2 seconds, useful for automated testing.

## Troubleshooting

- **"Not in a git repository"** - Make sure you're running the tool from within a git repository
- **Key bindings not working** - Ensure your terminal supports raw mode and TTY interaction
- **No worktrees found** - The tool will offer to create your first worktree