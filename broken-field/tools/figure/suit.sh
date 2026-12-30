#!/bin/sh
# One suit from sculpts to finished files: suit.sh PYTHON DATA WORK SUIT SIZE GAME. The bake is shared between three processes.
P=$1; D=$2; W=$3; U=$4; N=$5; H=$(dirname "$0"); Q='^$|^k |^Fra|Info: |Baking map|Deprecation|use_nodes|setuv'
rm -f "$W/$U-cut.npz"
"$P" "$H/build.py" cut "$D" "$W" "$U" 2>&1 | grep -vE "$Q"
[ -f "$W/$U-cut.npz" ] || exit 1
for i in 0 1 2; do "$P" "$H/build.py" bake "$D" "$W" "$U" "$N" $i 3 2>&1 | grep -vE "$Q" & done; wait
"$P" "$H/build.py" pack "$D" "$W" "$U" 3 2>&1 | grep -vE "$Q"
"$P" "$H/build.py" export "$D" "$W" "$U" "${6:-$H/../..}" 2>&1 | grep -vE "$Q"
