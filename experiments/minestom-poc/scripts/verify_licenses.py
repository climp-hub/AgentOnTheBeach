#!/usr/bin/env python3
"""Reads the declared license of every resolved dependency from its POM in ~/.m2
(walking <parent> POMs when the license is inherited). Usage: verify_licenses.py <deptree.txt>"""
import os
import re
import sys

M2 = os.path.expanduser('~/.m2/repository')


def pom_path(g, a, v):
    return os.path.join(M2, *g.split('.'), a, v, f'{a}-{v}.pom')


def licenses_of(g, a, v, depth=0):
    p = pom_path(g, a, v)
    if not os.path.exists(p) or depth > 6:
        return None, 'pom-not-found'
    t = open(p, encoding='utf-8', errors='replace').read()
    t_nocomment = re.sub(r'<!--.*?-->', '', t, flags=re.S)
    block = re.search(r'<licenses>(.*?)</licenses>', t_nocomment, re.S)
    if block:
        names = re.findall(r'<name>\s*(.*?)\s*</name>', block.group(1), re.S)
        return names, f'{g}:{a}:{v}'
    parent = re.search(r'<parent>(.*?)</parent>', t_nocomment, re.S)
    if parent:
        pg = re.search(r'<groupId>(.*?)</groupId>', parent.group(1)).group(1).strip()
        pa = re.search(r'<artifactId>(.*?)</artifactId>', parent.group(1)).group(1).strip()
        pv = re.search(r'<version>(.*?)</version>', parent.group(1)).group(1).strip()
        return licenses_of(pg, pa, pv, depth + 1)
    return [], 'none-declared'


coords = re.findall(r'([\w.\-]+):([\w.\-]+):jar:([\w.\-]+):(compile|runtime)', open(sys.argv[1]).read())
for g, a, v, scope in coords:
    names, src = licenses_of(g, a, v)
    via = '' if src == f'{g}:{a}:{v}' else f'  (inherited from {src})'
    print(f'{g}:{a}:{v} [{scope}] -> {names}{via}')
