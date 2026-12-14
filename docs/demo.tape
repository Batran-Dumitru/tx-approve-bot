# Records docs/demo.mp4 + docs/demo.gif from one live 1Claw run: vhs docs/demo.tape (from the repo root).
# Then an ffmpeg pass adds the animated build-log intro and "What I learned" outro.
Output docs/demo.mp4
Output docs/demo.gif
Set Shell bash
Set FontSize 18
Set Width 1280
Set Height 720
Set Padding 28
Set Margin 24
Set MarginFill "#d79921"
Set BorderRadius 10
Set WindowBar RingsRight
Set WindowBarSize 36
Set TypingSpeed 25ms
Set Theme "Gruvbox Light"
Set WaitPattern /build \$$/

Hide
Type "export PS1='\[\e[1;33m\]build\[\e[0m\] \$ ' && clear" Enter
Show
Type "# 01 goal: an agent pays testnet ETH, but anything over 0.0001 ETH waits for me" Enter
Sleep 1s
Type "ID=$(npm run -s pay -- 0x000000000000000000000000000000000000dEaD 0.0005 | tee /dev/tty | awk '/pending approval/{print $3}')" Enter
Wait@30s
Sleep 3s
Type "# 02 approve: the Telegram button calls handleTap(); here I call the same handler" Enter
Type "npm run -s simulate-tap -- $ID approve" Enter
Wait@30s
Sleep 3s
Type "# 03 check: over the 0.001 ETH hard cap, 1Claw refuses outright" Enter
Type "npm run -s pay -- 0x000000000000000000000000000000000000dEaD 0.01" Enter
Wait@30s
Sleep 4s
