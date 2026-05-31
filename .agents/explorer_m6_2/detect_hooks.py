import os
import re

# Simple AST-like parser to detect hook violations:
# Hook declared after a return statement at the component's top level.

hook_pattern = re.compile(r'\b(use[A-Z]\w*)\b')

def analyze_file(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # We will look for function declarations and check the order of return statements and hook calls.
    # A simple way is to use regex or scan line by line.
    lines = content.splitlines()
    
    # Track the current function, its brace depth, top-level returns, and subsequent hooks.
    brace_depth = 0
    in_component = False
    component_name = ""
    top_level_return_seen = False
    violations = []
    
    for i, line in enumerate(lines):
        line_num = i + 1
        stripped = line.strip()
        
        # Check for function component declaration
        # export default function ComponentName(
        # function ComponentName(
        # const ComponentName = (
        func_match = re.search(r'(?:export\s+default\s+)?function\s+([A-Z]\w*)', line) or \
                     re.search(r'const\s+([A-Z]\w*)\s*=\s*(?:\([^)]*\)|[a-zA-Z0-9_]+)\s*=>', line)
        
        if func_match and not in_component:
            in_component = True
            component_name = func_match.group(1)
            brace_depth = 0
            top_level_return_seen = False
            # Find the starting brace of the function body
            # If there's an opening brace on the same line or subsequent lines, we track it
        
        if in_component:
            # Count braces to track function depth
            # Note: This is a naive bracket matcher but works for most standard codebases
            open_braces = line.count('{')
            close_braces = line.count('}')
            
            # If we are entering the function, brace_depth starts tracking
            brace_depth += open_braces - close_braces
            
            # Check for top-level return
            # A top-level return in a component typically has brace_depth == 1 (inside function body)
            # e.g., if (!open) return null
            # we check if return is on the line and brace_depth is 1 (or 2 if nested in simple if)
            if 'return' in line and not line.strip().startswith('//') and not line.strip().startswith('/*'):
                # Exclude returns inside callbacks/nested functions (which would increase brace depth or be inside map/etc)
                # But a simple `if (!open) return null` will have return at top level structure
                # Let's say top-level return is when we are at brace_depth <= 2 (just inside the component function or a simple if)
                # and we are not inside a callback parameter like `useEffect(() => { return ... })`
                if brace_depth <= 2 and not any(cb in line for cb in ['=>', 'function', 'then', 'map', 'filter', 'forEach']):
                    top_level_return_seen = True
                    print(f"[{component_name}] Return statement found at line {line_num}: {stripped}")
            
            # Check for hook call
            hook_match = hook_pattern.search(line)
            if hook_match:
                hook_name = hook_match.group(1)
                # React hook is called. If we've already seen a top-level return, this is a violation!
                # Unless the hook is inside a nested function (which is a violation anyway, but let's check)
                if top_level_return_seen:
                    violations.append((line_num, hook_name, stripped))
            
            # If brace_depth goes to 0 or negative, we exited the component function
            if brace_depth <= 0 and open_braces - close_braces != 0:
                in_component = False
                if violations:
                    print(f"⚠️ VIOLATIONS in {component_name} ({filepath}):")
                    for v in violations:
                        print(f"  Line {v[0]}: Hook '{v[1]}' called after return. Line content: {v[2]}")
                violations = []

def scan_dir(directory):
    for root, dirs, files in os.walk(directory):
        if 'node_modules' in dirs:
            dirs.remove('node_modules')
        for file in files:
            if file.endswith('.tsx') or file.endswith('.ts'):
                analyze_file(os.path.join(root, file))

scan_dir('c:\\Dropbox\\CDE-OpenBIM\\client\\src')
