import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'p2',
  about: 'Count the attackers, count the defenders, then compare prices.',

  reading: [
    {
      id: 'count',
      kind: 'text',
      text: "Before you move, pick a piece you’re worried about and count. How many enemy pieces attack it, and how many of yours defend it? With more attackers than defenders, you’re usually about to lose something. Then compare prices. A pawn attacking your knight wins material even when the knight is defended.",
    },
    {
      id: 'knight',
      kind: 'board',
      fen: 'r1bqk1nr/pppp1ppp/2n5/2b5/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 1 5',
      from: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5',
      side: 'w',
      arrows: ['c6d4', 'c5d4', 'd1d4'],
      caption:
        "You’re White, and Black just played the bishop to c5. Look at your knight on d4. Two Black pieces attack it: the knight on c6 and the bishop on c5. One White piece defends it: the queen on d1. Two against one, so Black is about to win a knight.",
      check: [{ attackers: { d4: { white: ['d1'], black: ['c5', 'c6'] } }, on: { d4: 'white knight' } }],
    },
    {
      id: 'saves',
      kind: 'text',
      text: 'You have 42 legal moves here. Eight of them save the knight or trade it evenly. The other 34 lose it, including natural developing moves like Nc3, Bc4 and Bd3.',
      check: [{ legalMoves: 42, counts: { keep: 8, lose: 34 }, loses: ['Nc3', 'Bc4', 'Bd3'] }],
    },
    {
      id: 'free',
      kind: 'text',
      text: "The same count tells you what you can take. A piece with no defender is **hanging**, and you can take it for nothing. Any move can leave one behind, because a piece that moves stops defending whatever it was defending before. So look at the piece that just moved, then at the square it came from.",
    },
    {
      id: 'price',
      kind: 'text',
      text: "When a piece is defended, the price decides. A queen is worth 9 points, a rook 5, a knight or bishop 3 and a pawn 1. Take a defended pawn with a knight, and you pay 3 to win 1. It works the other way too. When a pawn attacks your knight, a defender doesn’t help, because your opponent is happy to give 1 for 3.",
    },
    {
      id: 'real',
      kind: 'text',
      text: 'Not every defender is real. One may have a piece in its way. Another may be **pinned**: it stands between an enemy piece and its own king, so moving it would be illegal. Follow each defender along its line to the square, and ask whether it may really move.',
    },
    {
      id: 'pin',
      kind: 'board',
      fen: 'r1bqkbnr/ppp2ppp/2n5/1B1pp3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
      from: 'e4 e5 Nf3 Nc6 Bb5 d5',
      side: 'w',
      arrows: ['f3e5', 'b5e8'],
      caption:
        "You’re White again. The knight on c6 seems to defend the pawn on e5. But your bishop on b5 looks straight through it at the king on e8. The knight is pinned and can’t take back, so Nxe5 wins a pawn.",
      check: [
        {
          attackers: { e5: { white: ['f3'], black: ['c6'] } },
          pinned: ['c6'],
          canMove: { f3: ['e5', 'd4', 'h4', 'g5', 'g1'] },
          trade: { Nxe5: 1 },
          keeps: ['Nxe5'],
        },
        { after: 'Nxe5', canMove: { c6: [] } },
      ],
    },
    {
      id: 'bait',
      kind: 'text',
      text: "One last look before you take. Your opponent may have left the piece there on purpose. Play the capture in your head, then find their best check or capture in the new position. If it costs you more than you just won, the piece is **bait**, and you leave it alone.",
    },
    {
      id: 'next',
      kind: 'do',
      text: "After every move your opponent makes, ask two questions before you touch anything. Which of my pieces is attacked more times than it’s defended? Which of theirs has no real defender?",
    },
  ],

  short: [
    {
      id: 's1',
      kind: 'text',
      text: 'Count before you move. How many pieces attack the square, and how many defend it? If more attack than defend, that piece is about to be lost.',
    },
    {
      id: 's2',
      kind: 'board',
      fen: 'r1bqk1nr/pppp1ppp/2n5/2b5/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 1 5',
      from: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5',
      side: 'w',
      arrows: ['c6d4', 'c5d4', 'd1d4'],
      caption: "Two Black pieces attack the knight on d4 and only the queen defends it. White has to do something about it now.",
      check: [{ attackers: { d4: { white: ['d1'], black: ['c5', 'c6'] } } }],
    },
    {
      id: 's3',
      kind: 'text',
      text: 'Then compare prices: queen 9, rook 5, knight and bishop 3, pawn 1. A pawn that takes your knight wins points even if you take back.',
    },
    {
      id: 's4',
      kind: 'text',
      text: "Check that each defender is real. Skip any piece with something in its way, and any piece pinned to its own king.",
    },
    {
      id: 's5',
      kind: 'text',
      text: 'Before you take something free, find their best check or capture afterwards. If it costs more than you won, leave it alone.',
    },
  ],

  concepts: [
    {
      id: 'count',
      name: 'Count attackers and defenders',
      para: 'count',
      questions: [
        {
          id: 'p2-count-1',
          kind: 'choice',
          fen: 'r1bqk1nr/pppp1ppp/2n5/2b5/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 1 5',
          from: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5',
          side: 'w',
          marks: ['d4'],
          ask: 'How many pieces attack your knight on d4, and how many defend it?',
          options: [
            'Two attack, one defends',
            { text: 'One attacks, one defends', wrong: 'You missed one attacker. The bishop on c5 stands right next to d4 on the diagonal.' },
            { text: 'Three attack, one defends', wrong: "The queen on d8 looks down the d-file, but her own pawn on d7 is in the way. She doesn’t attack d4." },
            { text: 'Two attack, two defend', wrong: "The king on e1 can’t reach d4. He covers only the squares right next to him." },
          ],
          why: 'The knight on c6 and the bishop on c5 attack it. Only the queen on d1 defends it.',
          check: [{ attackers: { d4: { white: ['d1'], black: ['c5', 'c6'] } }, on: { d7: 'black pawn', d8: 'black queen', e1: 'white king' } }],
        },
        {
          id: 'p2-count-2',
          kind: 'tap',
          fen: 'rnbqkb1r/ppp1pppp/8/3n4/2B5/2N5/PPPP1PPP/R1BQK1NR b KQkq - 1 4',
          from: 'e4 d5 exd5 Nf6 Nc3 Nxd5 Bc4',
          side: 'b',
          marks: ['d5'],
          ask: "You’re Black. Tap every White piece attacking your knight on d5.",
          answer: ['c3', 'c4'],
          rule: { type: 'attackers', of: 'd5', color: 'w' },
          why: 'The knight on c3 jumps to d5, and the bishop on c4 stands next to it on the diagonal. Two attackers, and only your queen on d8 defends.',
          check: [{ attackers: { d5: { white: ['c3', 'c4'], black: ['d8'] } } }],
        },
        {
          id: 'p2-count-3',
          kind: 'play',
          fen: 'rnbqkb1r/ppp1pppp/8/3n4/2B5/2N5/PPPP1PPP/R1BQK1NR b KQkq - 1 4',
          from: 'e4 d5 exd5 Nf6 Nc3 Nxd5 Bc4',
          side: 'b',
          ask: "You’re Black. Your knight on d5 is attacked twice and defended once. Save it.",
          accept: ['d5b6', 'd5f6', 'd5b4', 'd5f4', 'd5c3', 'c7c6', 'e7e6', 'c8e6'],
          why: 'You can move the knight away, trade it for the knight on c3, or bring a second defender with c6, e6 or Be6. Each one fixes the count.',
          wrong: {
            Nc6: 'Nc6 develops a piece, but d5 was still attacked twice and defended once, so the bishop takes your knight. If your queen takes back, the knight on c3 takes her. Count first, then develop.',
          },
          check: [
            {
              attackers: { d5: { white: ['c3', 'c4'], black: ['d8'] } },
              accept: ['d5b6', 'd5f6', 'd5b4', 'd5f4', 'd5c3', 'c7c6', 'e7e6', 'c8e6'],
              reply: { Nc6: 'Bxd5' },
            },
            { after: 'c6', attackers: { d5: { black: ['c6', 'd8'] } } },
            { after: 'e6', attackers: { d5: { black: ['d8', 'e6'] } } },
            { after: 'Be6', attackers: { d5: { black: ['d8', 'e6'] } } },
            { after: 'Nc6 Bxd5 Qxd5', attackers: { d5: { white: ['c3'] } } },
          ],
        },
      ],
      secondWay: {
        fen: 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
        from: 'e4 e5 Nf3 Nf6',
        side: 'w',
        marks: ['e5'],
        arrows: ['f3e5'],
        text: "Put a finger on one square: e5. Name every White piece that can capture there: the knight on f3. That’s one. Now name every Black piece that could take back there. The knight on f6 can’t reach e5, and the queen has to stop on e7. That’s zero. One against zero, so the pawn is lost.",
        check: [{ attackers: { e5: { white: ['f3'], black: [] } } }, { fen: 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 3', canMove: { d8: ['e7'] } }],
      },
    },

    {
      id: 'free',
      name: 'Spot the piece nobody defends',
      para: 'free',
      questions: [
        {
          id: 'p2-free-1',
          kind: 'play',
          fen: 'r1bqkb1r/pp2pppp/2np1n2/8/3NP3/2N2Q2/PPP2PPP/R1B1KB1R b KQkq - 1 6',
          from: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 d6 Qf3',
          side: 'b',
          ask: "You’re Black. White’s queen just went from d1 to f3. Take what she stopped defending.",
          accept: ['c6d4'],
          why: "On d1 the queen was the only piece defending the knight on d4. From f3 she can’t reach it, so your knight takes it for nothing.",
          wrong: {
            Bg4: "Bg4 attacks the queen, and she steps away to d3, where she defends the knight again. You missed it while it had no defender: Nxd4 was free.",
          },
          check: [
            { attackers: { d4: { white: [], black: ['c6'] } }, reply: { Bg4: 'Qd3' } },
            { after: 'Bg4 Qd3', attackers: { d4: { white: ['d3'] } } },
            { from: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 d6', attackers: { d4: { white: ['d1'] } } },
          ],
        },
        {
          id: 'p2-free-2',
          kind: 'play',
          fen: 'rnbqkb1r/p1pp2pp/4pn2/1p3p2/2PP4/6P1/PP2PPBP/RNBQK1NR w KQkq - 0 5',
          from: 'd4 f5 c4 Nf6 g3 e6 Bg2 b5',
          side: 'w',
          ask: "You’re White. Black just pushed a pawn from b7 to b5. Something behind it has no defender. Take it.",
          accept: ['g2a8'],
          why: 'The pawn on b7 was blocking your bishop. Now the diagonal from g2 runs all the way to a8, and nothing defends the rook there.',
          wrong: {
            cxb5: 'The pawn on b5 was free too, but it’s worth 1 point. The rook on a8 was worth 5, and after d5 your bishop can’t see it any more.',
          },
          check: [
            { attackers: { a8: { white: ['g2'], black: [] } }, on: { a8: 'black rook' }, reply: { cxb5: 'd5' } },
            { after: 'cxb5 d5', attackers: { a8: { white: [] } } },
            { from: 'd4 f5 c4 Nf6 g3 e6 Bg2', attackers: { a8: { white: [] } }, on: { b7: 'black pawn' } },
          ],
        },
        {
          id: 'p2-free-3',
          kind: 'tap',
          fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 w kq - 6 5',
          from: 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6',
          side: 'w',
          ask: "You’re White. Tap every White piece that nothing defends. Skip the pawns.",
          answer: ['a1', 'c4'],
          rule: { type: 'undefended', color: 'w' },
          why: 'Nothing covers the bishop on c4 or the rook on a1. A rook in the corner often has no defender, because the knight next to it blocks the queen.',
          check: [{ attackers: { c4: { white: [] }, a1: { white: [] } }, on: { b1: 'white knight', d1: 'white queen' } }],
        },
      ],
      secondWay: {
        fen: 'rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
        from: 'e4 e5 Nf3 Qh4',
        side: 'w',
        marks: ['h4'],
        arrows: ['f3h4'],
        text: "Imagine taking the piece, then ask who takes back. Black’s queen just landed on h4, and your knight on f3 can take her. Now look at each Black piece in turn: does any of them reach h4? None does. If nobody can take back, the piece is hanging.",
        check: [{ attackers: { h4: { white: ['f3'], black: [] } }, on: { h4: 'black queen' }, accept: ['f3h4'] }],
      },
    },

    {
      id: 'price',
      name: 'Compare the prices',
      para: 'price',
      questions: [
        {
          id: 'p2-price-1',
          kind: 'choice',
          fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
          from: 'e4 e5 Nf3 Nc6',
          side: 'w',
          arrows: ['f3e5'],
          ask: 'Your knight can take the pawn on e5. What does Nxe5 really cost you?',
          options: [
            'A knight for a pawn',
            { text: 'Nothing: you win a pawn', wrong: "You win the pawn first. Then the knight on c6 takes yours on e5, and none of your pieces can take back." },
            { text: "Nothing: it’s one piece each", wrong: 'One piece goes each way, but the prices differ. You give up 3 points and get 1.' },
            { text: 'Nothing: you take and jump back', wrong: "After Nxe5 it’s Black’s turn. The knight on c6 takes yours before it can leave." },
          ],
          why: 'The knight on c6 takes back, so you pay 3 points and win 1.',
          check: [{ attackers: { e5: { white: ['f3'], black: ['c6'] } }, trade: { Nxe5: -2 } }, { after: 'Nxe5 Nxe5', attackers: { e5: { white: [] } } }],
        },
        {
          id: 'p2-price-2',
          kind: 'play',
          fen: 'rnbqkb1r/ppp2ppp/4pn2/3pP3/3P4/8/PPPN1PPP/R1BQKBNR b KQkq - 0 4',
          from: 'e4 e6 d4 d5 Nd2 Nf6 e5',
          side: 'b',
          ask: "You’re Black. White’s pawn attacks your knight on f6. Your queen and the pawn on g7 both defend it. Your move.",
          accept: ['f6d7', 'f6e4', 'f6g8'],
          why: "Two defenders don’t help when a pawn is attacking. White gives 1 point for 3, so the knight has to go: d7, e4 or back to g8.",
          wrong: {
            Be7: 'Be7 adds a third defender, but the number of defenders was never the problem. White plays exf6 and gets a knight for a pawn.',
            c5: 'c5 is a good move at another time. Here White plays exf6 and gets a knight for a pawn, however you take back.',
          },
          check: [{ attackers: { f6: { white: ['e5'], black: ['d8', 'g7'] } }, reply: { Be7: 'exf6', c5: 'exf6' } }],
        },
        {
          id: 'p2-price-3',
          kind: 'play',
          fen: 'r1bqk1nr/ppp1bppp/2np4/3Pp3/2B1P3/5N2/PPP2PPP/RNBQK2R b KQkq - 0 5',
          from: 'e4 e5 Nf3 Nc6 Bc4 Be7 d4 d6 d5',
          side: 'b',
          ask: "You’re Black. White just pushed a pawn to d5. Your move.",
          accept: ['c6b8', 'c6b4', 'c6a5', 'c6d4'],
          why: "The pawn attacks your knight on c6. The pawn on b7 defends it, but a pawn for a knight suits White fine. The knight had to move.",
          wrong: {
            Nf6: 'Nf6 brings out one knight while the other is under attack. White plays dxc6, and after bxc6 you have lost a knight for a pawn.',
          },
          check: [{ attackers: { c6: { white: ['d5'], black: ['b7'] } }, reply: { Nf6: 'dxc6' } }],
        },
      ],
      secondWay: {
        fen: 'rnbqkbnr/ppp2ppp/3p4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3',
        from: 'e4 e5 Nf3 d6',
        side: 'w',
        arrows: ['f3e5', 'd6e5'],
        text: "Think of a capture as a purchase. You pay with the piece that takes, if the square is defended. Here the pawn on d6 defends the pawn on e5. Buy that pawn with your knight and you’ve paid 3 points for something worth 1.",
        check: [{ attackers: { e5: { white: ['f3'], black: ['d6'] } }, trade: { Nxe5: -2 } }],
      },
    },

    {
      id: 'real',
      name: 'Check that the defender is real',
      para: 'real',
      questions: [
        {
          id: 'p2-real-1',
          kind: 'tap',
          fen: 'r1bqkb1r/pppn1ppp/4pn2/3p4/2PP4/2N2N2/PP2PPPP/R1BQKB1R w KQkq - 4 5',
          from: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 Nbd7',
          side: 'w',
          marks: ['d5'],
          ask: "You’re White. Tap every Black piece that really defends the pawn on d5.",
          answer: ['e6', 'f6'],
          rule: { type: 'attackers', of: 'd5', color: 'b' },
          why: "The pawn on e6 and the knight on f6 can take back on d5. The queen on d8 can’t: her own knight on d7 is in the way.",
          check: [{ attackers: { d5: { white: ['c3', 'c4'], black: ['e6', 'f6'] } }, on: { d7: 'black knight', d8: 'black queen' } }],
        },
        {
          id: 'p2-real-2',
          kind: 'tap',
          fen: 'r1bqkbnr/ppp2pp1/2np3p/1B2p3/3PP3/5N2/PPP2PPP/RNBQK2R w KQkq - 0 5',
          from: 'e4 e5 Nf3 Nc6 Bb5 d6 d4 h6',
          side: 'w',
          marks: ['e5'],
          ask: "You’re White. Two Black pieces seem to defend the pawn on e5. Tap the one that can’t really take back.",
          answer: ['c6'],
          rule: { type: 'list' },
          wrong: {
            c6: 'Follow your bishop on b5: it runs through the knight to the king on e8.',
            d6: 'The pawn on d6 is free to capture on e5. Nothing pins it.',
            d8: "The queen on d8 isn’t defending e5. Her pawn on d6 blocks the file, and no diagonal takes her there.",
            f8: "The bishop on f8 can’t see e5. Its own pawn on d6 is in the way.",
          },
          why: 'The knight on c6 stands between your bishop on b5 and the king on e8. It may not move, so only the pawn on d6 defends e5.',
          check: [
            { attackers: { e5: { white: ['d4', 'f3'], black: ['c6', 'd6'] } }, pinned: ['c6'] },
            { after: 'dxe5', canMove: { c6: [], d6: ['e5', 'd5'] } },
          ],
        },
        {
          id: 'p2-real-3',
          kind: 'play',
          fen: 'r1b1k1nr/ppp2ppp/2n5/1B1qp3/1b1P4/2N2N2/PPP2PPP/R1BQK2R b KQkq - 3 6',
          from: 'e4 Nc6 d4 d5 exd5 Qxd5 Nf3 e5 Nc3 Bb4 Bb5',
          side: 'b',
          ask: "You’re Black. White’s bishop attacks from b5, and the knight on c3 seems to defend it. Does it? Your move.",
          accept: ['d5b5', 'b4c3'],
          why: "Your bishop on b4 pins the knight on c3 to the king on e1. It can’t take back on b5, so the bishop there was free. Bxc3+ keeps the win too.",
          check: [{ attackers: { b5: { white: ['c3'], black: ['d5'] } }, pinned: ['c3'], trade: { Qxb5: 3 } }],
        },
      ],
      secondWay: {
        fen: 'r1bqkbnr/ppp2ppp/2np4/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 4',
        from: 'e4 e5 Nf3 d6 Bb5+ Nc6',
        side: 'w',
        arrows: ['b5e8'],
        marks: ['c6'],
        text: 'A defender needs two things: a clear path and permission to move. The knight on c6 has a path to e5. But slide a finger along from b5: first the knight on c6, then the empty square d7, then the king on e8. Move the knight and the king is in check, which is illegal. No permission, so no defender.',
        check: [
          { on: { d7: 'empty', e8: 'black king' }, attackers: { e5: { black: ['c6', 'd6'] } }, pinned: ['c6'] },
          { after: 'd3', canMove: { c6: [] } },
        ],
      },
    },

    {
      id: 'bait',
      name: 'Look before you take',
      para: 'bait',
      questions: [
        {
          id: 'p2-bait-1',
          kind: 'play',
          fen: 'rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P1b1/2N5/PPPP1PPP/R1BQK2R b KQkq - 0 5',
          from: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5',
          side: 'b',
          ask: "You’re Black. White took on e5 and left the queen on d1 for your bishop. Your move.",
          accept: ['d6e5', 'g4e6', 'd6d5'],
          why: "The queen was bait. After Bxd1 White has Bxf7+ Ke7 Nd5#. You’re a pawn down, but you’re still in the game.",
          wrong: {
            Bxd1: "You win the queen and lose the game. White checks with Bxf7+, your king has only e7, and then Nd5# is checkmate.",
          },
          check: [
            { accept: ['d6e5', 'g4e6', 'd6d5'], reply: { Bxd1: 'Bxf7+' } },
            { after: 'Bxd1 Bxf7+', canMove: { e8: ['e7'] } },
            { after: 'Bxd1 Bxf7+ Ke7 Nd5#', state: 'checkmate' },
            { after: 'dxe5', material: { white: 36, black: 38 } },
          ],
        },
        {
          id: 'p2-bait-2',
          kind: 'play',
          fen: 'r1b1k2r/ppppqppp/2n5/4n3/1bP2B2/P4N2/1P1NPPPP/R2QKB1R w KQkq - 0 8',
          from: 'd4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7 a3 Ngxe5',
          side: 'w',
          ask: "You’re White. Your pawn on a3 attacks the bishop on b4, and Black didn’t move it. Your move.",
          accept: ['f3e5', 'f4e5', 'e2e3', 'd1c2', 'd1b3', 'e2e4', 'd1b1', 'f4e3'],
          why: 'The bishop was bait: axb4 runs into Nd3#. You dealt with that first, and nothing is lost.',
          wrong: {
            axb4: "Black answers Nd3#. The king has no free square, and your pawn on e2 can’t take the knight, because the queen on e7 pins it.",
          },
          check: [
            { attackers: { b4: { white: ['a3'] } }, reply: { axb4: 'Nd3#' } },
            { after: 'axb4 Nd3#', state: 'checkmate', attackers: { d3: { white: ['e2'] } }, pinned: ['e2'] },
          ],
        },
        {
          id: 'p2-bait-3',
          kind: 'play',
          fen: 'r1bqkb1r/pppp1ppp/2nn4/1B2N3/8/8/PPPP1PPP/RNBQR1K1 b kq - 0 6',
          from: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 Re1 Nd6 Nxe5',
          side: 'b',
          ask: "You’re Black. Your knight on d6 attacks the bishop on b5, and nothing defends it. Your move.",
          accept: ['c6e5', 'f8e7'],
          why: 'The bishop on b5 was bait. White’s knight on e5 stands in front of the rook on e1, ready to move away with check. You closed that line first.',
          wrong: {
            Nxb5: "White’s knight leaves e5 with Nxc6+. The rook on e1 is now checking your king, so you have to deal with that while the knight takes your queen.",
          },
          check: [
            { attackers: { b5: { white: [], black: ['d6'] } }, reply: { Nxb5: 'Nxc6+' } },
            { after: 'Nxb5 Nxc6+', state: 'check', attackers: { e8: { white: ['e1'] }, d8: { white: ['c6'] } } },
          ],
        },
      ],
      secondWay: {
        fen: 'rnbqkbnr/ppppp3/7p/6p1/3P1p2/4P1B1/PPP2PPP/RN1QKBNR b KQkq - 0 5',
        from: 'd4 f5 Bg5 h6 Bh4 g5 Bg3 f4 e3',
        side: 'b',
        arrows: ['f4g3', 'd1h5'],
        text: "Say it as a story: I take, and then they do what? Your pawn on f4 can take the bishop on g3. Now be White for a moment. The queen on d1 has an open diagonal to h5, and Qh5# ends the game. The bishop was free, and it cost everything.",
        check: [
          { attackers: { g3: { black: ['f4'] } }, loses: ['fxg3'], reply: { fxg3: 'Qh5#' } },
          { after: 'fxg3 Qh5#', state: 'checkmate' },
        ],
      },
    },
  ],

  guided: [
    {
      id: 'p2-g1',
      fen: 'r1bqk1nr/ppp2pp1/2np3p/2b1p3/2B1P2N/2P5/PP1P1PPP/RNBQ1RK1 b kq - 1 6',
      from: 'e4 e5 Nf3 h6 Bc4 Nc6 O-O Bc5 c3 d6 Nh4',
      side: 'b',
      say: "You’re Black. White’s knight just jumped to h4. Count it: who attacks h4, and who defends it?",
      steps: [
        {
          accept: ['d8h4'],
          right: "Nothing of White’s reaches h4, so your queen on d8 slides down the diagonal and takes a knight for free.",
          check: [{ attackers: { h4: { white: [], black: ['d8'] } } }],
        },
      ],
    },
    {
      id: 'p2-g2',
      fen: 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
      from: 'e4 e5 Nf3 Nc6 Bb5 a6',
      side: 'w',
      say: "You’re White. Black’s pawn on a6 attacks your bishop on b5. Which is worth more? Play your move.",
      steps: [
        {
          accept: ['b5a4', 'b5c6', 'b5c4', 'b5e2', 'b5d3', 'b5f1'],
          right: 'A pawn was about to win a bishop. Yours is now out of its reach, or traded for a knight worth the same 3 points.',
          wrong: {
            'O-O': 'Castling is a good habit, but first look at what just moved. The pawn takes your bishop on b5, and nothing of yours can take back.',
            Nc3: 'Nc3 defends the bishop, and that isn’t enough. After axb5 Nxb5 you have one pawn for it: 1 point for 3.',
          },
          check: [
            { attackers: { b5: { white: [], black: ['a6'] } }, reply: { 'O-O': 'axb5', Nc3: 'axb5' } },
            { after: 'O-O axb5', attackers: { b5: { white: [] } } },
          ],
        },
      ],
    },
    {
      id: 'p2-g3',
      fen: 'r1bq1rk1/pp2nppp/4pn2/2pp4/1bPP4/P1NBPN2/1P3PPP/R1BQ1RK1 w - - 1 9',
      from: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6 a3 Ne7',
      side: 'w',
      say: "You’re White. The pawn on c5 defends Black’s bishop on b4. Is the bishop safe there? Compare prices, then move.",
      steps: [
        {
          accept: ['a3b4'],
          right: 'You pay with a pawn. Even after cxb4 you have won 3 points for 1, so the defender on c5 changed nothing.',
          wrong: {
            dxc5: 'dxc5 wins a pawn, but the bishop slips away by taking your knight on c3. A pawn on a3 was already attacking it: 1 point for 3.',
          },
          check: [{ attackers: { b4: { white: ['a3'], black: ['c5'] } }, trade: { axb4: 2 }, reply: { dxc5: 'Bxc3' } }],
        },
      ],
    },
    {
      id: 'p2-g4',
      fen: 'r1bqk2r/ppp2ppp/1nn5/4p1b1/8/2NP1NP1/PP2PPBP/R1BQ1RK1 w kq - 1 9',
      from: 'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7 d3 Bg5',
      side: 'w',
      say: "You’re White. Black’s bishop came to g5, where the queen on d8 defends it. Count the attackers.",
      steps: [
        {
          accept: ['c1g5', 'f3g5'],
          right: 'Two attackers, the bishop on c1 and the knight on f3, against one defender. You take, the queen takes back, and you take her too.',
          check: [{ attackers: { g5: { white: ['c1', 'f3'], black: ['d8'] } } }, { after: 'Bxg5 Qxg5', keeps: ['Nxg5'] }, { after: 'Nxg5 Qxg5', keeps: ['Bxg5'] }],
        },
      ],
    },
    {
      id: 'p2-g5',
      fen: 'r3kbnr/pppq2pp/2np1p2/4p3/2BPP1b1/2P5/PP1N1PPP/RNBQ1RK1 b kq - 2 7',
      from: 'e4 e5 Nf3 f6 Bc4 Nc6 O-O d6 d4 Bg4 c3 Qd7 Nfd2',
      side: 'b',
      say: "You’re Black. White’s knight just went from f3 to d2. What was it standing in front of?",
      steps: [
        {
          accept: ['g4d1'],
          right: 'The knight on f3 was shielding the queen. Now your bishop on g4 sees d1, and the rook on f1 can only win back a bishop for her.',
          check: [
            { attackers: { d1: { white: ['f1'], black: ['g4'] } }, trade: { Bxd1: 6 } },
            { from: 'e4 e5 Nf3 f6 Bc4 Nc6 O-O d6 d4 Bg4 c3 Qd7', attackers: { d1: { black: [] } }, on: { f3: 'white knight' } },
          ],
        },
      ],
    },
    {
      id: 'p2-g6',
      fen: 'rn1qkb1r/ppp1pppp/8/3n4/3P2b1/2N2N1P/PPP2PP1/R1BQKB1R w KQkq - 1 7',
      from: 'e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3 Bg4 h3 Nd5',
      side: 'w',
      say: "You’re White. Black’s knight just left f6 for d5. What did it stop defending?",
      steps: [
        {
          accept: ['h3g4', 'c3d5'],
          right: {
            hxg4: 'The knight on f6 was the bishop’s only defender. Without it, your pawn takes on g4 for free.',
            Nxd5: 'You trade knights, and after Qxd5 the bishop on g4 is still hanging to your pawn on h3.',
          },
          check: [
            { attackers: { g4: { white: ['h3'], black: [] } } },
            { from: 'e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3 Bg4 h3', attackers: { g4: { black: ['f6'] } } },
            { after: 'Nxd5 Qxd5', attackers: { g4: { white: ['h3'] } }, keeps: ['hxg4'] },
          ],
        },
      ],
    },
    {
      id: 'p2-g7',
      fen: 'r2qkbnr/1pp2ppp/p1p5/4p3/4P1b1/5N2/PPPP1PPP/RNBQ1RK1 w kq - 2 6',
      from: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O Bg4',
      side: 'w',
      say: "You’re White. The pawn on e5 has no defender, and your knight on f3 attacks it. Look before you take, then play your move.",
      steps: [
        {
          accept: ['h2h3', 'd2d3', 'f1e1', 'a2a4', 'a2a3', 'd1e2', 'b2b3', 'd2d4', 'b1c3', 'c2c3', 'b1a3', 'g1h1', 'b2b4', 'c2c4', 'h2h4', 'd1e1', 'g2g3'],
          right: 'You kept the queen covered. The pawn on e5 was bait: Nxe5 opens the line from g4 to your queen on d1.',
          wrong: {
            Nxe5: 'The pawn was free, but your knight was shielding the queen. Now the bishop on g4 takes her: 9 points for 1.',
          },
          check: [
            { attackers: { e5: { white: ['f3'], black: [] } }, reply: { Nxe5: 'Bxd1' } },
            { after: 'Nxe5', attackers: { d1: { black: ['g4'] } } },
          ],
        },
      ],
    },
  ],
}

export default lesson
