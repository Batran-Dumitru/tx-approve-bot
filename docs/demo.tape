# Records docs/demo.mp4 + docs/demo.gif from one live run: vhs docs/demo.tape
Output docs/demo.mp4
Output docs/demo.gif
Set Shell bash
Set FontSize 18
Set Width 1280
Set Height 720
Set Padding 20
Set TypingSpeed 25ms
Set Theme "Catppuccin Mocha"

Hide
Type "export PS1='> ' && clear" Enter
Show

Type "# tx-approve-bot: an agent pays testnet ETH through 1Claw Intents." Enter
Type "# Over 0.0001 ETH, a 1Claw consensus policy holds the tx for a human." Enter
Sleep 1s
Type "ID=$(npm run -s pay -- 0x000000000000000000000000000000000000dEaD 0.0005 | tee /dev/tty | awk '/pending approval/{print $3}')" Enter
Wait@30s
Sleep 4s
Type "# The Telegram button calls handleTap(). Here we call the same handler as the approver:" Enter
Sleep 1s
Type "npm run -s simulate-tap -- $ID approve" Enter
Wait@30s
Sleep 4s
Type "# Over the 0.001 ETH hard cap, 1Claw refuses outright:" Enter
Sleep 1s
Type "npm run -s pay -- 0x000000000000000000000000000000000000dEaD 0.01" Enter
Wait@30s
Sleep 5s
