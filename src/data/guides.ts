// src/data/guides.ts
//
// Study guides shown at /guides and /guides/:slug.
//
// Content format (rendered by src/pages/public/GuideDetail.tsx). Each string in
// `content` is one block:
//   "## Heading"            -> section heading   ("### Heading" for a sub-heading)
//   "- item\n- item"        -> bulleted list (each line starts with "- ")
//   "1. item\n2. item"      -> numbered list
//   "| A | B |\n| --- | --- |\n| 1 | 2 |"  -> table (second line is the divider)
//   "> text"                -> quote
//   "```\ncode\n```"        -> code block
//   anything else           -> paragraph
// Inside any block: `inline code`, **bold** and [label](/guides/other-slug) links
// (internal paths starting with "/" or full https:// URLs only).
//
// Metadata:
//   published  real date (YYYY-MM-DD) the guide first went live. Leave it out if
//              unknown. Never backdate: it is sent to search engines.
//   updated    date (YYYY-MM-DD) the guide was last reviewed or changed.
//   category   shown on the guide and used to pick related guides.
//   sources    references shown under the article. `url` must be https://.
//   image      optional absolute https:// URL of a 1200px-wide image for search results.

export interface GuideSource {
  label: string;
  url?: string;
}

export interface Guide {
  slug: string;
  title: string;
  description: string;
  /** ISO date (YYYY-MM-DD) the guide was last reviewed. */
  updated: string;
  /** ISO date (YYYY-MM-DD) the guide was first published. Omit if unknown. */
  published?: string;
  category?: string;
  sources?: GuideSource[];
  /** Absolute https:// image URL used in structured data. */
  image?: string;
  content: string[];
}

export const GUIDES: Guide[] = [
  {
    "slug": "active-recall-for-coding",
    "title": "Active Recall for Coding Students: A Practical Method",
    "description": "Why re-reading notes and re-watching tutorials doesn't build real programming skill, and how to use active recall to actually retain what you learn.",
    "category": "Study skills",
    "updated": "2026-11-28",
    "sources": [
      {
        "label": "Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. Psychological Science, 17(3), 249-255."
      },
      {
        "label": "Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students' learning with effective learning techniques. Psychological Science in the Public Interest, 14(1), 4-58."
      }
    ],
    "content": [
      "Most students studying programming default to passive review: re-reading textbook chapters, re-watching a tutorial, or scrolling back through lecture slides. This feels productive because the material feels familiar the second time — but familiarity is not the same as being able to produce the answer from memory, which is what an exam or a coding interview actually demands.",
      "Active recall flips this: instead of reviewing material, you force yourself to reproduce it from memory first, then check where you were wrong. For programming specifically, this means closing your notes and trying to write a function from scratch, explain what a piece of code does line by line, or answer \"what would this loop output\" before running it.",
      "## Why re-reading feels like learning but isn't",
      "When you re-read code or notes you have just seen, your brain recognises it instantly. That sense of \"yes, I know this\" is easy to mistake for knowledge. Psychologists sometimes call this the illusion of fluency. The trouble is that an exam, a lab test or a job interview never hands you the answer to recognise. It gives you a blank page and a problem.",
      "Research on the \"testing effect\" has repeatedly found that trying to retrieve information from memory strengthens it more than studying it again, even when the retrieval attempt is imperfect. In programming this matters even more, because writing code is a retrieval task from start to finish: you have to remember syntax, choose a structure, and recall how the pieces fit.",
      "## Five active recall exercises for programming",
      "You do not need special tools for any of these. A notebook, a plain text editor and a few minutes are enough.",
      "- **Blank-page function.** Pick a small task you studied, such as reversing a string or finding the largest number in a list, close everything, and write the solution from scratch. Only then compare it with your notes.\n- **Predict the output.** Before you run a snippet, write down exactly what it will print. If you are wrong, that gap is the lesson.\n- **Explain it aloud.** Walk through a piece of code line by line as if teaching a friend who has never programmed. Anywhere you hesitate or wave your hands is a weak spot.\n- **Fill in the deleted lines.** Take a working solution, delete the key lines, and rebuild them from memory.\n- **Debug from the error alone.** Read only the error message and write down what you think is wrong and how you would fix it, before you look at the code.",
      "Here is what the first exercise looks like in practice. Suppose you are asked to write a function that reverses a string. You close your notes and write:",
      "```\ndef reverse_string(text):\n    result = \"\"\n    for char in text:\n        result = char + result\n    return result\n```",
      "Now you check it. Does `reverse_string(\"loop\")` return `\"pool\"`? Did you remember to start with an empty string? Did you know why adding each new character to the front works? If you got stuck at any point, you have found exactly what to review, instead of re-reading everything.",
      "## A worked example: recursion",
      "Recursion is a topic many first-year students find slippery, which makes it ideal for active recall. After your lecture, close the material and write down, from memory, the answers to four questions: What is recursion? What is a base case and why is it required? What is the recursive case? What does a short example look like?",
      "A typical attempt at the example might be a factorial function:",
      "```\ndef factorial(n):\n    if n == 0:\n        return 1\n    return n * factorial(n - 1)\n```",
      "Now compare with your notes. Suppose you wrote the recursive line but forgot the base case. That is a very specific, very useful discovery: \"I understand the idea of calling the function again, but I forget that something has to stop it.\" Write that sentence in your notes. Next time you review recursion, you start there.",
      "## Spacing: when to recall",
      "Spacing matters as much as the recall itself. Reviewing the same topic once a day for four days beats cramming it for the same total time in one sitting, because each retrieval attempt after a gap strengthens memory more than reviewing something still fresh in your mind.",
      "A practical weekly loop: learn a new topic, attempt a recall exercise on it the next day, again after three days, and again after a week. If you consistently get it right without looking, you've moved it to long-term memory and can space it out further, for example to two weeks and then a month. If you get it wrong, that is not failure; it is the system telling you the topic needs another short session sooner.",
      "- **Day 0:** learn the topic in class or from your reading.\n- **Day 1:** blank-page recall, 10 to 15 minutes.\n- **Day 3:** a different exercise on the same topic, such as predicting output.\n- **Day 7:** a mixed recall session combining this topic with an older one.\n- **Day 14 and later:** quick checks, only if the topic still feels shaky.",
      "## Using past questions and projects",
      "For exam prep specifically, past questions work better than notes for this reason: they force recall under conditions similar to the actual test, rather than passive recognition. Treat them as practice, not as something to read. Attempt each question on paper, in a time limit, without your notes, and only then mark yourself against the marking guide or your lecturer's solutions.",
      "Small projects do the same job. Building a tiny program, such as a grade calculator or a to-do list in the terminal, makes you retrieve syntax, structure and debugging habits in one go. When you get stuck, resist the urge to open the tutorial immediately. Spend a few minutes trying to recall the next step first.",
      "## Common mistakes",
      "- **Peeking too early.** If you check your notes after ten seconds of struggle, you are back to recognition. Give yourself a real attempt, even a few minutes.\n- **Marking yourself too generously.** \"I basically knew that\" is not the same as writing it correctly. Be strict.\n- **Only practising the easy parts.** It is more comfortable to repeat what you already know. Deliberately spend time on the topics you got wrong.\n- **Skipping the check step.** Recall without comparison leaves wrong ideas uncorrected. Always compare against a trusted source.\n- **Doing it only once.** A single recall session helps, but the benefit compounds when you repeat it after gaps.",
      "## Fitting it into a busy week",
      "You do not need hours. Two or three recall sessions of 20 minutes each, placed in your timetable as fixed blocks, will do more for a programming module than a long weekend of re-reading. Put them right after lectures when possible, while the material is fresh enough to recall but you still have to work for it.",
      "The principle to remember is simple: close the book first, struggle a little, then check. The struggle is not a sign that the method is failing; it is the part that builds the memory.",
      "The same principle works for any subject, not just programming. [How to use past questions](/guides/how-to-use-past-questions) applies it to exam papers."
    ]
  },
  {
    "slug": "python-loops-made-easy",
    "title": "Python Loops Made Easy: For, While, and When to Use Each",
    "description": "A clear, beginner-friendly explanation of for loops and while loops in Python, with common mistakes to avoid.",
    "category": "Programming",
    "updated": "2026-11-28",
    "sources": [
      {
        "label": "The Python Tutorial: More Control Flow Tools (for statements, range, break and continue). Python Software Foundation.",
        "url": "https://docs.python.org/3/tutorial/controlflow.html"
      }
    ],
    "content": [
      "A loop lets you repeat a block of code without writing it out multiple times. Python has two loop types: `for` loops, which repeat a fixed number of times or over a known sequence, and `while` loops, which repeat as long as a condition stays true.",
      "This guide walks through both, shows when each is the right tool, and covers the mistakes that trip up most first-year students. Every example is short enough to type out and run yourself, which is the best way to learn them.",
      "## The for loop",
      "Use a `for` loop when you know what you're iterating over — a list of students, a range of numbers, the characters in a string. Example: `for student in students: print(student)` runs once per item in the list, in order, and stops automatically when the list is exhausted.",
      "```\nstudents = [\"Ada\", \"Tunde\", \"Chioma\"]\nfor student in students:\n    print(student)\n```",
      "On each pass, the variable `student` takes the next value from the list. You can loop over almost any collection this way, including strings, where each character is one item:",
      "```\nfor char in \"code\":\n    print(char)\n```",
      "## Counting with range()",
      "`range(n)` is commonly paired with `for` when you need a fixed count rather than an existing list: `for i in range(5): print(i)` prints 0 through 4. A frequent beginner mistake is expecting `range(5)` to include 5 — it doesn't; it stops one before the given number.",
      "`range` accepts up to three arguments: where to start, where to stop (not included), and the step size.",
      "```\nfor i in range(5):\n    print(i)        # 0 1 2 3 4\n\nfor i in range(1, 6):\n    print(i)        # 1 2 3 4 5\n\nfor i in range(0, 10, 2):\n    print(i)        # 0 2 4 6 8\n```",
      "When you need both the position and the value, use `enumerate` instead of managing a counter yourself:",
      "```\nscores = [72, 65, 88]\nfor position, score in enumerate(scores, start=1):\n    print(position, score)\n```",
      "## Building a result: the accumulator pattern",
      "Many loops exist to build up a single answer. You create a variable before the loop, update it inside the loop, and use it afterwards. This is called an accumulator.",
      "```\nscores = [72, 65, 88]\ntotal = 0\nfor score in scores:\n    total += score\naverage = total / len(scores)\nprint(average)      # 75.0\n```",
      "A common bug is creating the accumulator inside the loop, which resets it to zero on every pass. Put the starting value before the loop.",
      "## The while loop",
      "Use a `while` loop when you don't know in advance how many repetitions you need — only the condition that should stop it. Example: `while attempts < 3: attempts += 1` keeps running until the condition becomes false. The most common bug here is forgetting to update the variable inside the loop (like `attempts += 1`), which creates an infinite loop that never stops.",
      "```\nattempts = 0\nwhile attempts < 3:\n    attempts += 1\n    print(\"Attempt\", attempts)\n```",
      "A more realistic case is one where the number of repetitions depends on the data. How many months does it take for savings of 1000 to reach 1500 at 5% growth per month?",
      "```\nbalance = 1000\nmonths = 0\nwhile balance < 1500:\n    balance *= 1.05\n    months += 1\nprint(months)       # 9\n```",
      "You could not write that as a `for` loop without already knowing the answer. That is the sign that `while` is the right tool.",
      "## Choosing between them",
      "A good rule of thumb: if you can say \"for each item in this collection,\" reach for `for`. If you can only say \"keep going until this becomes true,\" reach for `while`.",
      "- \"Print every student's name\" → `for`\n- \"Add up all the scores in a list\" → `for`\n- \"Repeat 10 times\" → `for` with `range(10)`\n- \"Keep asking until the user types a valid number\" → `while`\n- \"Keep halving the number until it is below 1\" → `while`",
      "## Controlling a loop: break, continue and else",
      "`break` exits a loop immediately, useful when you find what you're looking for and don't need to keep checking. `continue` skips the rest of the current iteration and moves to the next one, useful for skipping items that don't meet a condition without exiting the whole loop.",
      "```\nnames = [\"Ada\", \"Tunde\", \"Chioma\", \"Emeka\"]\nfor name in names:\n    if name == \"Chioma\":\n        print(\"Found her\")\n        break\n\nfor n in range(1, 8):\n    if n % 2 == 0:\n        continue\n    print(n)        # 1 3 5 7\n```",
      "Python also lets a loop have an `else` block, which runs only if the loop finished without hitting `break`. It is handy for \"search, and do something if nothing was found\":",
      "```\nfor n in range(2, 10):\n    if n == 7:\n        print(\"found 7\")\n        break\nelse:\n    print(\"not found\")\n```",
      "## Loops inside loops",
      "You can place one loop inside another. The inner loop runs completely for every single pass of the outer loop. A multiplication table is the classic example:",
      "```\nfor row in range(1, 4):\n    for col in range(1, 4):\n        print(row * col, end=\" \")\n    print()\n```",
      "This prints three rows of three numbers. If the outer loop runs 3 times and the inner loop runs 3 times, the body runs 9 times in total. Nested loops get slow quickly as the numbers grow, so keep an eye on how many times the innermost line actually runs.",
      "## Common mistakes to avoid",
      "**Infinite loops.** The loop condition never becomes false because the variable is never updated:",
      "```\ncount = 0\nwhile count < 3:\n    print(count)\n    # forgot count += 1, so this never stops\n```",
      "If this happens in a terminal, press Ctrl+C to stop the program, then fix the update line.",
      "**Off-by-one errors.** `range(5)` gives 0 to 4, and `range(1, 5)` gives 1 to 4. When your output has one item too many or too few, check the start and stop values first.",
      "**Changing a list while looping over it.** Removing items from a list during a `for` loop shifts the remaining items and makes the loop skip some of them:",
      "```\nnums = [2, 4, 6, 7]\nfor n in nums:\n    if n % 2 == 0:\n        nums.remove(n)\nprint(nums)         # [4, 7]  (4 should have been removed)\n```",
      "Build a new list instead:",
      "```\nnums = [2, 4, 6, 7]\nodd_only = [n for n in nums if n % 2 != 0]\nprint(odd_only)     # [7]\n```",
      "**Using range(len(x)) when you do not need the index.** Looping directly over the items is shorter and harder to get wrong. Reach for `range(len(x))` only when you genuinely need the position, and even then `enumerate` is usually cleaner.",
      "## Practice exercises",
      "Try each one on your own before reading the answer, because that struggle is where the learning happens.",
      "- Add up the numbers from 1 to 100.\n- Count the vowels in a word.\n- Print the numbers 1 to 15, but print \"Fizz\" for multiples of 3, \"Buzz\" for multiples of 5, and \"FizzBuzz\" for multiples of both.\n- Simulate a guessing game that keeps checking guesses from a list until it finds the secret number, and report how many guesses it took.",
      "Possible solutions:",
      "```\n# 1. Sum from 1 to 100\ntotal = 0\nfor n in range(1, 101):\n    total += n\nprint(total)        # 5050\n\n# 2. Count vowels\ndef count_vowels(text):\n    count = 0\n    for ch in text.lower():\n        if ch in \"aeiou\":\n            count += 1\n    return count\nprint(count_vowels(\"Programming\"))   # 3\n\n# 3. FizzBuzz\nfor i in range(1, 16):\n    if i % 15 == 0:\n        print(\"FizzBuzz\")\n    elif i % 3 == 0:\n        print(\"Fizz\")\n    elif i % 5 == 0:\n        print(\"Buzz\")\n    else:\n        print(i)\n\n# 4. Guessing game\nguesses = [50, 25, 37, 42]\nsecret = 42\ntries = 0\nwhile tries < len(guesses):\n    guess = guesses[tries]\n    tries += 1\n    if guess == secret:\n        break\nprint(tries)        # 4\n```",
      "Notice that FizzBuzz checks the multiple of 15 first. If you check 3 or 5 first, the \"FizzBuzz\" case is never reached. Order matters in an `if`/`elif` chain, which is a very common exam question.",
      "## How to practise from here",
      "Reading about loops only gets you part of the way. Type every example instead of copying it, change a number, and predict what will happen before you run it. When you can write all four exercises above from a blank page, you understand loops well enough for most first-year programming exams."
    ]
  },
  {
    "slug": "how-to-calculate-cgpa-nigeria",
    "title": "How to Calculate Your CGPA in Nigerian Universities",
    "description": "A step-by-step breakdown of GPA and CGPA calculation under the Nigerian 5-point and 4-point grading scales, with a worked example.",
    "category": "Grades & GPA",
    "updated": "2026-11-28",
    "sources": [
      {
        "label": "Your institution's student handbook or academic regulations (the authoritative source for your grading scale, rounding rules and classification)."
      }
    ],
    "content": [
      "Most Nigerian universities and polytechnics grade coursework on either a 5-point or 4-point scale. Before you can calculate your CGPA, you need to know which scale your institution uses — this is usually stated in your student handbook, and it changes the grade points attached to each letter grade.",
      "This guide explains the difference between GPA and CGPA, walks through the calculation step by step with worked examples, shows how degree classes are usually decided, and gives you a formula for working out what you need next semester to reach a target.",
      "## GPA versus CGPA",
      "GPA (Grade Point Average) is your average for a single semester. CGPA (Cumulative Grade Point Average) is your average across every semester you have completed so far. Your CGPA is the number that ends up on your transcript and decides your degree class, so it is the one to protect.",
      "## The grade scales",
      "On the common 5-point scale: A = 5 points, B = 4 points, C = 3 points, D = 2 points, E = 1 point, F = 0 points. On the 4-point scale, A = 4.0, B = 3.0 (or 3.5 for B+), C = 2.0, D = 1.0, F = 0.0. Always confirm your institution's exact breakdown before relying on any calculator, including this app's.",
      "Score ranges differ between schools too. A frequently used 5-point arrangement is A for 70 to 100, B for 60 to 69, C for 50 to 59, D for 45 to 49, E for 40 to 44 and F below 40, but some institutions draw the lines differently or leave out E. Your handbook is the final word.",
      "## The calculation, step by step",
      "Step 1: For each course, multiply the grade point by the course's credit unit to get the \"quality points\" for that course. A course worth 3 units with a B (4 points) gives you 12 quality points.",
      "Step 2: Add up the quality points for every course you took in the semester. Separately, add up the credit units for every course that semester.",
      "Step 3: Divide total quality points by total credit units. That result is your GPA for that semester.",
      "Step 4: To get your CGPA, repeat the process across every semester you've completed — sum all quality points across all semesters, sum all credit units across all semesters, and divide. CGPA is cumulative, not an average of your semester GPAs, so a semester with more credit units carries more weight.",
      "## Worked example: one semester",
      "Here is a single semester on the 5-point scale:",
      "- CSC101, 3 units, grade A (5 points) → 3 × 5 = 15 quality points\n- MTH101, 3 units, grade B (4 points) → 3 × 4 = 12 quality points\n- PHY101, 2 units, grade C (3 points) → 2 × 3 = 6 quality points\n- GST101, 2 units, grade A (5 points) → 2 × 5 = 10 quality points\n- ENG101, 2 units, grade B (4 points) → 2 × 4 = 8 quality points",
      "Total quality points: 15 + 12 + 6 + 10 + 8 = 51. Total credit units: 3 + 3 + 2 + 2 + 2 = 12. GPA = 51 ÷ 12 = 4.25.",
      "## Worked example: two semesters",
      "Worked example (5-point scale): Semester 1 — 18 total units, 72 quality points → GPA = 4.00. Semester 2 — 20 total units, 76 quality points → GPA = 3.80. CGPA after two semesters = (72 + 76) / (18 + 20) = 148 / 38 = 3.89, not the simple average of 4.00 and 3.80.",
      "The simple average of 4.00 and 3.80 is 3.90, which is close but not the same. The gap grows when the two semesters have very different credit loads, which is why the correct method always works from total quality points and total units.",
      "A common mistake is averaging semester GPAs directly instead of recalculating from total quality points and total units — this gives a wrong CGPA whenever your credit load differs between semesters.",
      "## How degree classes are usually decided",
      "Degree classification is based on your final CGPA. On the 5-point scale, the bands commonly used in Nigerian universities are:",
      "- First Class: 4.50 to 5.00\n- Second Class Upper: 3.50 to 4.49\n- Second Class Lower: 2.40 to 3.49\n- Third Class: 1.50 to 2.39\n- Pass: 1.00 to 1.49",
      "Institutions can vary slightly, and polytechnics use their own classification such as Distinction and Credit on a 4-point scale. If you study at a polytechnic, the [ND and HND GPA guide](/guides/how-to-calculate-nd-hnd-gpa-polytechnic) covers that scale in full. Check your handbook for the exact boundaries that apply to you.",
      "## What do I need next semester to reach my target?",
      "This is the question most students really want answered, and it has a clean formula. Let your current CGPA be C over U units completed, and suppose next semester has N units. If your target CGPA after next semester is T, the GPA you need next semester is:",
      "```\nrequired GPA = (T × (U + N) − C × U) ÷ N\n```",
      "For example, suppose you have completed 60 units with a CGPA of 3.50, so your quality points so far are 3.50 × 60 = 210. Next semester has 20 units and you want a CGPA of 3.60 afterwards. Total units become 80, so you need 3.60 × 80 = 288 quality points in total. You already have 210, so you need 78 more from 20 units: 78 ÷ 20 = 3.90.",
      "If the answer comes out above the maximum of your scale, the target is not reachable in one semester, and you can spread the improvement across several. This kind of calculation is far more motivating than hoping for the best, because it turns a vague wish into a specific number per course.",
      "## Why credit units matter so much",
      "A 4-unit course affects your GPA twice as much as a 2-unit course. That means a single poor grade in a high-unit course can outweigh several good grades in small ones. When you plan your study time, weigh courses by credit units as well as by how difficult they feel.",
      "## Common mistakes",
      "- Averaging semester GPAs instead of using total quality points and total units.\n- Using the wrong scale, for example a 4-point table for a 5-point school.\n- Forgetting to include courses with an F, which count in the units but add zero quality points.\n- Ignoring how your institution treats repeated or carry-over courses, since policies differ.\n- Rounding too early. Keep full precision until the final answer, then round to two decimal places.",
      "## Check your result against official records",
      "Calculators and apps are excellent for planning, but your official CGPA is the one on your transcript. After results are released, compare your own calculation with the published one. If they differ, the cause is usually a different grade scale, a different treatment of repeated courses, or a missing course, and your department can explain which.",
      "If a semester has gone badly, the [CGPA recovery plan](/guides/recover-from-a-bad-semester-cgpa) shows how to work out the average you need from here, and [carry-over courses and your CGPA](/guides/carry-over-courses-and-cgpa) explains how retakes are counted."
    ]
  },
  {
    "slug": "build-a-weekly-study-timetable",
    "title": "How to Build a Weekly Study Timetable That Actually Works",
    "description": "A step-by-step method for turning your class schedule, deadlines and energy levels into a realistic weekly study plan you can keep up with all semester.",
    "category": "Study skills",
    "updated": "2026-11-28",
    "content": [
      "Many students make a study timetable in the first week of semester, follow it for three days, and quietly abandon it. The usual reason is not laziness. The plan was built for an imaginary student with unlimited energy, no travel time and no surprises. A timetable that works is one that fits your real week, including the parts that are messy.",
      "This guide shows a six-step method for building one. You can do it with a notebook, a calendar app or any planner. The tool matters far less than the habit of looking at your week before it starts.",
      "## Step 1: Write down everything that is already fixed",
      "Start with the things you cannot move: lectures, labs, tutorials, work shifts, religious services, regular family commitments, and sleep. Put in travel time too. A lecture that starts at 10:00 and a commute of 45 minutes is really an 09:15 commitment.",
      "Be honest about meals, chores and rest. If you leave them out, the plan will look roomier than your week really is, and you will fall behind on day one.",
      "## Step 2: Estimate how much study each course needs",
      "A common guideline in higher education is to expect two to three hours of independent study for every hour you spend in class, although the right number depends on the course and on you. A 3-unit course with three hours of lectures a week may therefore need six to nine hours of reading, practice and revision around it.",
      "Courses are not equal. List your courses and mark each one as heavy, medium or light, based on how difficult it feels and how many credit units it carries, since high-unit courses move your CGPA the most. Give the heavy ones more time and place them earlier in your best hours.",
      "## Step 3: Find your best hours",
      "Most people have a part of the day when they concentrate best. For some it is early morning, for others late evening. Notice when you actually get through reading without drifting, and put your hardest work there. Save easier tasks, such as tidying notes or copying up a lab report, for your low-energy slots.",
      "## Step 4: Block sessions, not whole evenings",
      "Instead of writing \"study 6 to 10 pm\", create specific blocks of 45 to 90 minutes, each with one course and one clear task, for example \"MTH101: past question 2 and 3\" or \"CSC102: rewrite loop notes from memory\". A named task is far easier to start than an open evening.",
      "Put a short break between blocks, and use it properly. Stand up, drink water, step away from your phone. Studying for long stretches without breaks tends to reduce focus rather than increase it.",
      "## Step 5: Leave buffer time",
      "Plan roughly 70 to 80 percent of your free time and leave the rest empty. Things will overrun. A lecturer will set a surprise quiz, power or data will fail, a friend will need help, or you will simply be tired. If every minute is allocated, one disruption collapses the whole week. A spare block or two lets you catch up without guilt.",
      "## Step 6: Review the plan every week",
      "Set a fixed 15 to 20 minutes, perhaps on Sunday evening, to look at the coming week. Check deadlines, quizzes and tests, move blocks around, and set one clear goal for each course. At the same time, look back at what happened last week. Which blocks did you skip, and why? Adjust the plan to match reality instead of blaming yourself.",
      "## A sample week",
      "Here is how part of a week might look for a student with morning lectures on Monday, Wednesday and Friday:",
      "- **Monday:** lectures 08:00 to 12:00. 15:00 to 16:00 review of the morning's notes using recall questions. 19:00 to 20:30 reading for the heaviest course.\n- **Tuesday:** free of lectures. 09:00 to 10:30 and 11:00 to 12:30 practice problems for a heavy course. 16:00 to 17:00 assignment work.\n- **Wednesday:** lectures. 14:00 to 15:00 notes review. 18:00 to 19:30 light reading.\n- **Thursday:** tutorials plus 10:00 to 11:30 past questions. Evening off.\n- **Friday:** lectures. Short review in the afternoon.\n- **Saturday:** one long block of assignment or project work, plus a weekly review of what is coming next.\n- **Sunday:** rest, then a 20-minute plan for the next week.",
      "## Handling deadlines and tests",
      "When a deadline is announced, work backwards. For a report due in three weeks, mark a date for finishing research, a date for the first draft, and a date for a final check. Then place those dates in your timetable as normal blocks. Breaking a large deadline into smaller steps stops the last-minute panic that so many students describe.",
      "## Common mistakes",
      "- **Planning every minute.** Leave gaps.\n- **Ignoring travel and meals.** They are part of the week.\n- **Making blocks too long.** Two 45-minute blocks beat one exhausted three-hour block.\n- **Vague tasks.** \"Study chemistry\" is hard to start. \"Do five past questions on acids and bases\" is not.\n- **Never reviewing.** A plan you never revisit slowly drifts away from your real life.\n- **Comparing your schedule with a friend's.** Courses, commutes and energy levels differ.",
      "## When life gets in the way",
      "You will miss blocks. When that happens, do not abandon the whole plan. Move the missed block to your buffer time, or drop the lowest priority task of the week and keep going. Consistency over a semester matters much more than a perfect week.",
      "A study timetable is not a promise to be perfect. It is a way of deciding in advance where your time will go, so that you spend your energy on the work rather than on deciding what to do next.",
      "If power cuts or limited data keep breaking your plan, see [how to study with unstable power and limited data](/guides/study-with-unstable-power-and-limited-data). To make sure your timetable also protects your attendance, read [class attendance requirements and how to track them](/guides/class-attendance-requirement-how-to-track)."
    ]
  },
  {
    "slug": "four-week-exam-revision-plan",
    "title": "A Four-Week Revision Plan for University Exams",
    "description": "A practical week-by-week plan for revising before exams, covering how to audit the syllabus, practise with past questions, manage the final days and sit the paper well.",
    "category": "Study skills",
    "updated": "2026-11-28",
    "sources": [
      {
        "label": "Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. Psychological Bulletin, 132(3), 354-380."
      },
      {
        "label": "Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students' learning with effective learning techniques. Psychological Science in the Public Interest, 14(1), 4-58."
      }
    ],
    "content": [
      "Revision works best when it starts well before the exam timetable is released. Four weeks is enough for most courses if you use the time deliberately, and it is short enough that you can start even if the date is closer than you would like. This plan breaks the month into four stages, each with a clear purpose.",
      "The plan assumes you are balancing several courses. If you are revising for many papers at once, apply the same structure to each one and weight your time by credit units and how confident you feel.",
      "## Before week one: audit the syllabus",
      "List every topic you could be asked about. Use the course outline, your lecture notes and past questions. Then rate each topic with a simple traffic light: green means you could explain it without help, amber means you half remember it, and red means you are lost.",
      "This one-page audit is the most valuable thing you will do, because it tells you where your time should go. Most students revise what they already know, because it feels good. Your red and amber topics are where the marks are.",
      "## Week 4 before the exam: rebuild your foundation",
      "Focus on understanding, not speed. Go through the red topics first. Read your notes and the textbook, watch a lecture recording if needed, and ask classmates or your lecturer about anything that still makes no sense. Aim to get every red topic up to amber.",
      "At the end of each study session, close your notes and write a short summary from memory. This is active recall, and it shows you at once what has actually stuck. Make a one-page summary sheet for each course as you go, with formulas, definitions and key examples.",
      "## Week 3: switch to practice",
      "Move from reading to doing. Work through past questions, tutorial sheets and textbook problems. Try each question without notes first, then check your answer and study the gaps. For calculation courses, practise full worked solutions, not just the final answers, because exam markers award marks for method.",
      "In this week, start spacing your revision. Return to topics you studied in week four and test yourself again. If you can do them cold, they are moving into long-term memory.",
      "## Week 2: timed practice and mixing topics",
      "Start sitting full past papers in exam conditions, with a timer, no notes and no phone. This trains you to manage time and handle pressure, which are separate skills from knowing the material. After each paper, mark it carefully and list your errors in three groups: knowledge gaps, careless mistakes, and time problems. Each group needs a different fix.",
      "Also mix topics within a session instead of staying on one for hours. Switching between related topics, sometimes called interleaving, is harder in the moment but helps you recognise which method a question needs. In an exam, nobody tells you which chapter a question comes from.",
      "## Final week: consolidate, do not cram",
      "In the last seven days, resist the urge to learn large amounts of new material. Instead, go over your summary sheets, redo questions you previously got wrong, and rehearse key formulas and definitions from memory. Keep sessions shorter and more frequent, and keep up your normal meals and exercise.",
      "Sleep is part of revision. Memory is consolidated during sleep, and tired recall is unreliable recall. An all-nighter before a paper usually costs more marks than it earns.",
      "## The day before",
      "- Check the time, venue and what you must bring, such as your ID, pens, calculator and any allowed materials.\n- Do a light review of your summary sheets for an hour or two, not a marathon.\n- Prepare your bag and clothes, and plan your journey with spare time for delays.\n- Eat properly and go to bed at a reasonable hour.",
      "## In the exam hall",
      "- **Read the instructions fully.** Check how many questions to answer and how marks are distributed.\n- **Plan your time by marks.** If a question carries 20 of 100 marks, aim to spend about a fifth of your time on it.\n- **Start with questions you are confident about.** This builds momentum and secures easy marks.\n- **Show your working.** Partial marks are common for correct methods even when the final answer is wrong.\n- **Leave time to check.** Ten minutes at the end often catches careless errors.\n- **If you blank, move on.** Come back after finishing other questions; your memory often returns.",
      "## After the exam",
      "When a paper is over, take a short break and then turn your attention to the next one. Do not spend the evening going over every question with classmates, since it rarely helps and often adds stress. Once results are out, study your marked script if you can. It shows you which habits cost marks and helps you plan better for the next semester.",
      "## A note on weighting your time",
      "If you have several courses, give more time to high-unit courses and to the ones where you are furthest from your target. A simple approach is to divide your available hours in proportion to credit units, and then shift a little time from your strongest course to your weakest. Revisit the split at the end of each week.",
      "Revision is not about how many hours you sit with your books. It is about turning weak topics into strong ones in the time you have. A plan, a traffic-light audit, regular practice under test conditions and enough sleep will carry you further than any amount of last-minute panic.",
      "Past papers are the fastest way to see how a lecturer tests a course. The guide on [how to use past questions](/guides/how-to-use-past-questions) shows how to turn them into a topic map and a timed practice routine that fits into the weeks above."
    ]
  },
  {
    "slug": "lecture-notes-cornell-method",
    "title": "Better Lecture Notes: The Cornell Method and How to Review Them",
    "description": "Learn how to take lecture notes that you can actually study from, using the Cornell method, a short review routine, and ways to cope with fast lecturers.",
    "category": "Study skills",
    "updated": "2026-11-28",
    "sources": [
      {
        "label": "Pauk, W. How to Study in College (the origin of the Cornell note-taking system)."
      },
      {
        "label": "Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students' learning with effective learning techniques. Psychological Science in the Public Interest, 14(1), 4-58."
      }
    ],
    "content": [
      "Taking notes is not the same as writing down everything the lecturer says. Students who try to copy every word usually end up with pages of text they never read again, and they miss the ideas because they were busy writing. Good notes capture the structure of the lecture and give you something to study from later.",
      "This guide explains what to do before, during and after a lecture, introduces the Cornell method, and shows how to turn your notes into questions you can use for revision.",
      "## Before the lecture: a two-minute preparation",
      "If your lecturer has posted slides or a reading list, skim the headings or the topic before you arrive. You do not need to understand it fully. You just need a rough map, so new ideas have somewhere to attach. Even checking the title and the previous lecture's summary helps.",
      "## During the lecture: capture ideas, not sentences",
      "Listen for the main point of each section, then write it in your own words. Short phrases, symbols and abbreviations are enough. Leave gaps for anything you missed, rather than falling behind while trying to catch it. You can fill the gaps afterwards from the slides, the textbook or a classmate.",
      "Mark anything the lecturer stresses, such as \"this will come up in the exam\", repeats, or spends a long time on. Also mark anything you do not understand with a question mark so you can follow it up.",
      "## The Cornell method",
      "The Cornell method was developed by Walter Pauk at Cornell University and is still widely taught because it builds review into the page itself. You divide each page into three areas:",
      "- **The notes column (right, about two-thirds of the width):** where you write your notes during the lecture.\n- **The cue column (left, about one-third):** left empty during the lecture. Afterwards you fill it with keywords or questions about the notes beside it.\n- **The summary (bottom, a few lines):** after the lecture, you summarise the whole page in two or three sentences.",
      "Draw a vertical line about a third of the way from the left edge and a horizontal line near the bottom of the page. Write the course, date and topic at the top.",
      "## A sample page",
      "Suppose your economics lecture was on supply and demand. During the class you might write in the notes column: \"Demand: quantity buyers want at each price. Price up, quantity demanded down (law of demand). Shifts: income, tastes, price of substitutes.\"",
      "After the lecture, in the cue column you write questions such as \"What is the law of demand?\" and \"What can shift the demand curve?\" At the bottom you write a summary: \"Demand shows how much buyers want at different prices; a change in price moves along the curve, while changes in income or tastes shift the whole curve.\" Notice that writing that summary forces you to decide what really matters.",
      "## After the lecture: the ten-minute review",
      "Within 24 hours of the lecture, spend about ten minutes on it. Do these three things:",
      "- Fill the gaps and clear up unclear points using the slides or textbook.\n- Write cue questions in the left column.\n- Write the summary at the bottom.",
      "This short review matters because memory fades fast after a first exposure. A quick return the same day or the next day catches ideas before they disappear and costs far less effort than learning them again from scratch before exams.",
      "## Using the cue column to study",
      "When you revise, cover the notes column with a sheet of paper and read only the cue questions. Try to answer each one aloud or on paper, then uncover the notes and check. This turns your notes into an active recall tool. Questions you get wrong deserve another look a few days later.",
      "## When the lecturer is too fast",
      "- Write only keywords and leave space; fill in the detail afterwards.\n- Use abbreviations, such as w/ for with, b/c for because, and arrows for cause and effect.\n- Ask a polite question or approach the lecturer after class if you miss a key point.\n- Compare notes with a classmate and fill each other's gaps.\n- If your institution allows it, ask permission before recording the lecture, and use the recording to fill in blanks, not to replace listening.",
      "## Handwritten or typed?",
      "Some studies suggest that handwriting encourages you to summarise rather than transcribe, while typing makes it tempting to copy word for word. Results are mixed, and the best method is the one that makes you think about the material. If you type, make yourself paraphrase, and use a template with a cue area and summary so that you still do the review step.",
      "## Common mistakes",
      "- **Copying slides word for word.** The slides are usually available, so use your note time to capture the explanations.\n- **Never reviewing.** Notes you do not revisit do very little.\n- **Rewriting notes neatly instead of testing yourself.** Tidy notes feel productive, but retrieval is what builds memory.\n- **Having no system.** Keep one notebook or folder per course, date every page, and keep a running list of unanswered questions.",
      "## Putting it together",
      "Prepare briefly, listen for ideas, write in your own words, add cues and a summary within a day, and use the cue column to quiz yourself before tests. None of these steps takes long, and together they give you a set of notes that are ready for revision long before exam week arrives."
    ]
  },
  {
    "slug": "using-ai-to-study-responsibly",
    "title": "Using AI to Study Without Cheating: A Student's Guide",
    "description": "How to use AI tools as a study partner without breaking academic integrity rules, including what they are good at, where they fail, and prompts that help you learn.",
    "category": "Study skills",
    "updated": "2026-11-28",
    "sources": [
      {
        "label": "UNESCO (2023). Guidance for generative AI in education and research."
      },
      {
        "label": "Your institution's academic integrity policy and the instructions for each assignment."
      }
    ],
    "content": [
      "AI chat tools can explain a concept at midnight, quiz you before a test and give feedback on your reasoning. Used well, they can make studying faster and less lonely. Used badly, they can leave you with answers you do not understand, wrong information you trust, or a misconduct case. This guide explains how to get the benefits while staying on the right side of the line.",
      "## Start with your institution's rules",
      "Policies on AI differ between universities, departments and even individual courses. Some allow limited use with disclosure, some allow it for studying but not for graded work, and some ban it for certain assignments. Read your student handbook and the instructions for each assignment. If a rule is unclear, ask your lecturer before you use a tool, not after you have submitted.",
      "A useful test: if you would be uncomfortable showing your lecturer exactly how you used the tool, you have probably crossed a line. Submitting AI-generated text as your own work, where the rules do not allow it, is academic dishonesty, however it is phrased.",
      "## What AI is good at",
      "- **Explaining concepts in different ways.** If a textbook explanation does not click, ask for a simpler one, an analogy or a worked example.\n- **Generating practice questions.** Ask for questions on a topic, then answer them yourself without help.\n- **Summarising your own notes.** Paste in your notes and ask for the key points to check what you may have missed.\n- **Giving feedback on your reasoning.** Explain your answer to a problem and ask where it might be flawed.\n- **Helping you plan.** It can turn a deadline into a list of smaller steps.",
      "## Where AI fails",
      "AI tools can sound confident and be wrong. They sometimes invent facts, formulas, quotations and references that look real but do not exist. They may not know your lecturer's specific methods, your course's notation or recent changes in a field. Maths and coding answers can contain subtle errors, and the explanation can be fluent even when the result is not correct.",
      "For these reasons, treat AI as a study partner who is often helpful but sometimes mistaken. Check anything important against your lecture notes, textbook or a trusted source before relying on it. Never cite a reference supplied by an AI without finding the original yourself.",
      "## Habits that help you learn",
      "**Attempt first.** Try the problem or write your answer before you ask for help. The effort of trying is what makes the explanation stick. If you ask for the answer first, you get the feeling of understanding without the learning.",
      "**Ask for hints, not solutions.** Instead of \"solve this\", ask \"give me a hint for the first step\" or \"what concept should I use here?\" You can always ask for more help afterwards.",
      "**Teach it back.** After an explanation, write it in your own words without looking, then compare. If you cannot, you did not understand it yet.",
      "**Redo the problem.** After seeing a worked solution, close it and solve a similar problem on your own.",
      "**Ask for questions, not just answers.** A request such as \"quiz me on chapter 4, one question at a time, and wait for my answer before correcting me\" turns the tool into an active recall partner.",
      "## Example prompts that support learning",
      "- \"Explain how a hash table works as if I am a first-year student, then give me three questions to test my understanding. Do not show the answers yet.\"\n- \"Here is my solution to this probability question. Do not give the answer, but tell me whether my reasoning has any mistakes.\"\n- \"Make a five-question quiz from these notes and mark my answers when I send them.\"\n- \"I have an essay due in two weeks. Help me break it into smaller tasks with dates, but do not write any of it.\"",
      "## What not to do",
      "- Do not submit AI-written text, code or solutions as your own work where this is not allowed.\n- Do not use AI to answer questions in closed or supervised assessments.\n- Do not copy references or quotations without verifying them.\n- Do not paste in another person's private information, or confidential material that you are not permitted to share.\n- Do not let it replace the thinking. If you cannot explain your answer without the tool, you are not ready to be assessed on it.",
      "## Protect your privacy",
      "Anything you type into an online tool is processed by a third party. Avoid entering sensitive personal details such as your full address, ID numbers, passwords or private contact details. Read the privacy policy of any tool you use regularly, especially if you upload documents.",
      "## If you do use AI in an assignment",
      "When the rules allow it, be open about it. Note which tool you used and what you used it for, for example \"I used an AI assistant to generate practice questions and to check my explanation of X.\" Disclosure protects you and shows that you have taken ownership of your learning.",
      "## A simple checklist before you use it",
      "- Is this use allowed by my institution and this assignment?\n- Have I tried the work myself first?\n- Am I asking for understanding rather than a finished answer?\n- Will I verify the output against a reliable source?\n- Could I explain the result to someone else without the tool?",
      "The students who gain most from AI are the ones who still do the hard thinking themselves. Let it explain, quiz and challenge you, and keep the learning, and the final work, in your own hands."
    ]
  },
  {
    "slug": "how-to-calculate-nd-hnd-gpa-polytechnic",
    "title": "ND and HND GPA Calculation for Nigerian Polytechnics",
    "description": "The 4.0 grading scale most polytechnics use, a worked semester example, how CGPA builds across ND1 and ND2, and how Distinction and Credit classes are decided.",
    "category": "Grades & GPA",
    "published": "2026-11-28",
    "updated": "2026-11-28",
    "sources": [
      {
        "label": "Your institution's student handbook or academic regulations (the authoritative source for your grading scale, rounding rules and classification)."
      },
      {
        "label": "National Board for Technical Education (NBTE) guidelines for ND and HND programmes, on which the typical 4.0 scale above is based. Institutions may adjust details."
      }
    ],
    "content": [
      "If you study for a National Diploma (ND) or Higher National Diploma (HND), your grades are usually calculated on a 4.0 scale rather than the 5.0 scale most Nigerian universities use. The arithmetic is the same, but the letter grades, the grade points and the final classes are different, so a calculator set to the wrong scale will give you the wrong CGPA.",
      "This guide uses the 4.0 arrangement commonly associated with the National Board for Technical Education (NBTE). Treat it as a typical example, not a rule for every school. Your institution's student handbook or academic regulations are the final authority, and some schools adjust the score bands or the grade points.",
      "## The 4.0 scale most polytechnics use",
      "| Score range | Grade | Grade points |\n| --- | --- | --- |\n| 75 to 100 | A | 4.00 |\n| 70 to 74 | AB | 3.50 |\n| 65 to 69 | B | 3.25 |\n| 60 to 64 | BC | 3.00 |\n| 55 to 59 | C | 2.75 |\n| 50 to 54 | CD | 2.50 |\n| 45 to 49 | D | 2.25 |\n| 40 to 44 | E | 2.00 |\n| 0 to 39 | F | 0.00 |",
      "Notice that there are more steps between A and F than on the university scale, and the gaps between grade points are smaller (0.25 or 0.50 rather than a full point). One grade step therefore moves your GPA less, which also means small slips add up quietly across a semester.",
      "## The calculation is the same: quality points divided by credit units",
      "For each course, multiply the grade points by the course's credit units to get its quality points. Add up the quality points for the semester, add up the credit units, and divide. If you have read the [university CGPA guide](/guides/how-to-calculate-cgpa-nigeria), this is exactly the same method with different grade points.",
      "## Worked example: one ND semester",
      "The course codes below are examples only.",
      "- COM 111, 3 units, grade A (4.00) → 3 × 4.00 = 12.00 quality points\n- MTH 111, 2 units, grade B (3.25) → 2 × 3.25 = 6.50 quality points\n- ENG 111, 2 units, grade AB (3.50) → 2 × 3.50 = 7.00 quality points\n- ELE 111, 3 units, grade C (2.75) → 3 × 2.75 = 8.25 quality points\n- GNS 111, 2 units, grade BC (3.00) → 2 × 3.00 = 6.00 quality points",
      "Total quality points: 12.00 + 6.50 + 7.00 + 8.25 + 6.00 = 39.75. Total credit units: 3 + 2 + 2 + 3 + 2 = 12. GPA = 39.75 ÷ 12 = 3.3125, which most schools round to 3.31. Check your handbook for the rounding rule, and keep full precision until the final step.",
      "## Building your CGPA across semesters",
      "Your CGPA is not the average of your semester GPAs. It is total quality points across all semesters divided by total credit units across all semesters, so a heavier semester counts for more. Here is a case where the difference is large:",
      "- Semester 1: 30 units, 114.00 quality points, GPA 3.80\n- Semester 2: 15 units, 39.00 quality points, GPA 2.60",
      "The simple average of 3.80 and 2.60 is 3.20. The correct CGPA is (114.00 + 39.00) ÷ (30 + 15) = 153.00 ÷ 45 = 3.40. The heavier semester pulled the result up, which is why you should always work from totals.",
      "## How classes are decided",
      "Polytechnic awards are usually described as Distinction, Upper Credit, Lower Credit and Pass. These are the bands commonly used with the 4.0 scale:",
      "| Class | CGPA band |\n| --- | --- |\n| Distinction | 3.50 to 4.00 |\n| Upper Credit | 3.00 to 3.49 |\n| Lower Credit | 2.50 to 2.99 |\n| Pass | 2.00 to 2.49 |",
      "In many schools a CGPA below 2.00 means the requirements for an award have not been met, and the student may be placed on probation or asked to repeat, depending on the institution. Many schools also calculate the HND CGPA from HND courses alone, but this is not universal, so confirm whether your ND results count towards your HND classification.",
      "## Planning your next semester",
      "Suppose you finish ND1 with 45 units and a CGPA of 3.40. Semester 3 has 24 units and you want a CGPA of 3.50 afterwards. Total units become 69, so you need 3.50 × 69 = 241.50 quality points in total. You already have 3.40 × 45 = 153.00, so you need 88.50 more from 24 units: 88.50 ÷ 24 = 3.6875, about 3.69. Because the maximum is 4.00, this target is realistic but demanding. It means mostly AB and A grades, with extra attention to the courses that carry the most units.",
      "## Common mistakes",
      "- Using the 5.0 university table for a 4.0 polytechnic course load.\n- Treating AB, BC and CD as if they were the same as A, B and C. They are separate grades with their own points.\n- Leaving out a failed course. An F adds zero quality points but its units still count, so it pulls the average down. See [carry-over courses and your CGPA](/guides/carry-over-courses-and-cgpa).\n- Averaging semester GPAs instead of using total quality points and total units.\n- Rounding grade points or GPAs too early.",
      "## Check against your official result",
      "Run your own calculation and compare it with the published GPA after each result release. If the numbers differ, the usual causes are a different scale, a different rounding rule, a missing course or a different carry-over policy. Your department or exams office can tell you which, and it is far easier to correct early than at the point of graduation."
    ]
  },
  {
    "slug": "carry-over-courses-and-cgpa",
    "title": "Carry-Over Courses and Your CGPA: What Changes",
    "description": "What a failed or carried-over course does to your GPA, why retake policies differ, and how to clear carry-overs without damaging your next semester.",
    "category": "Grades & GPA",
    "published": "2026-11-28",
    "updated": "2026-11-28",
    "sources": [
      {
        "label": "Your institution's student handbook or academic regulations (the authoritative source for your grading scale, rounding rules and classification)."
      }
    ],
    "content": [
      "A carry-over is a course you failed or did not complete and must take again before you can graduate. Almost every student fears them, but they are manageable once you know exactly how your institution counts them and plan for them early. This guide explains what a carry-over does to your GPA and CGPA, the two ways institutions commonly treat retakes, and how to clear them without sinking the rest of your results.",
      "The details differ between universities, polytechnics and even faculties, so use the examples here to understand the mechanics, then check your handbook for the rule that applies to you.",
      "## What a failed course does to your GPA",
      "A failed course gives zero grade points, but its credit units still count in the denominator. That is why an F hurts more than a missing course would. Take this semester on a 5-point scale:",
      "- Course 1, 3 units, grade A (5) → 15 quality points\n- Course 2, 3 units, grade B (4) → 12 quality points\n- Course 3, 2 units, grade C (3) → 6 quality points\n- Course 4, 2 units, grade F (0) → 0 quality points",
      "Total quality points are 33 and total units are 10, so the GPA is 3.30. A student who forgets the failed course divides 33 by 8 and gets 4.13, which is wrong by more than three quarters of a point. The F stays in the calculation.",
      "## Two common ways retakes are counted",
      "Institutions generally handle a retaken course in one of two ways. Imagine a student with 60 completed units and 204 quality points, so a CGPA of 3.40, including one failed 3-unit course. The student retakes it and earns a C, which is 9 quality points on the 5-point scale.",
      "- **Both attempts count.** The failed attempt stays in the totals and the retake is added. Units become 63 and quality points become 213, so the CGPA is 213 ÷ 63 = 3.38. The retake grade is below the student's average, so the CGPA dips slightly even though the student passed.\n- **The retake replaces the failure.** The failed attempt is removed from the CGPA and the new grade takes its place. Units stay at 60 and quality points become 213, so the CGPA is 213 ÷ 60 = 3.55.",
      "Some schools also cap the retake grade, for example at a pass grade, or record the retake with a different status on the transcript. Because the outcome ranges from a small dip to a clear rise, find out which rule applies before you decide how much effort the retake needs.",
      "## Why timing and unit load matter",
      "Carry-overs compete with your normal courses. Many institutions set a maximum number of units per semester, and a carry-over uses part of that allowance. Some courses are offered only in one semester of the year, so a missed retake can delay graduation by a full session. Look at three things as soon as results are released:",
      "- **When the course is next offered.** Check the departmental course list or ask your course adviser.\n- **How many units you can register.** Add the carry-over units to your planned load and confirm the total is allowed.\n- **What must be cleared before graduation.** Final-year and project courses often have prerequisites, so an old failure can block a new course.",
      "## How to approach a retake",
      "A retake is not the same as repeating what you did the first time. Start by finding out why you failed, because a different result needs a different approach.",
      "- **Review your performance, not just your grade.** If your institution allows you to see your script or a marking breakdown, ask for it. If not, compare your answers with the course outline and past questions.\n- **Name the cause.** Was it attendance, a gap in prerequisite knowledge, time management in the exam, or workload that semester? Pick the one or two causes that explain most of the lost marks.\n- **Talk to the lecturer early.** Ask which topics students usually find hardest and which resources are most useful.\n- **Use past questions diagnostically.** The guide on [how to use past questions](/guides/how-to-use-past-questions) shows a method that finds weak topics quickly.\n- **Study actively.** Re-reading the same notes is what most failing students did the first time. Practise retrieval instead, as explained in [active recall for coding students](/guides/active-recall-for-coding). The principle applies to any subject.",
      "## Protecting the rest of your semester",
      "The most common second mistake is putting so much into the carry-over that current courses slip. Weight your time by credit units, so a 4-unit current course gets more hours than a 2-unit carry-over. Build the retake into a weekly timetable rather than treating it as an emergency, using the method in [build a weekly study timetable](/guides/build-a-weekly-study-timetable).",
      "## Common mistakes",
      "- Ignoring a carry-over until final year, when it can block graduation.\n- Assuming the retake grade replaces the old one without checking the rule.\n- Leaving the failed course out of CGPA calculations.\n- Registering for a carry-over without checking the unit limit or timetable clashes.\n- Studying the same way and expecting a different result.",
      "If you are worried about a specific carry-over, speak to your course adviser or level adviser. They see these cases every session and can explain what is possible at your institution. If you want to know how much a weak result changes your overall picture, the [CGPA recovery plan](/guides/recover-from-a-bad-semester-cgpa) shows the numbers."
    ]
  },
  {
    "slug": "class-attendance-requirement-how-to-track",
    "title": "Class Attendance Requirements: How to Track Yours",
    "description": "How attendance percentages work, how many classes you can miss under a 75% rule, and a simple weekly routine that keeps you eligible for exams.",
    "category": "Student life",
    "published": "2026-11-28",
    "updated": "2026-11-28",
    "sources": [
      {
        "label": "Your institution's student handbook or academic regulations (the authoritative source for your grading scale, rounding rules and classification)."
      }
    ],
    "content": [
      "Many Nigerian institutions expect students to attend a minimum share of scheduled classes before they are allowed to sit the exam for that course. A figure around 75% is common, but the exact rule, the way it is counted and the consequences differ between schools and sometimes between faculties. This guide shows you how to turn the rule into numbers, track it without stress and avoid the unpleasant surprise of finding out at exam time that you are short.",
      "Always confirm the rule in your student handbook or ask your department. The examples below use 75% because it is widely used, and you can replace it with your own figure.",
      "## The arithmetic",
      "Attendance percentage is classes attended divided by classes held, multiplied by 100. The more useful number is how many classes you can miss. If the minimum is 75%, you may miss up to 25% of the classes held, rounded down to a whole number:",
      "```\nallowed absences = floor(classes held × (1 − required rate))\n\n75% rule, 24 classes held: floor(24 × 0.25) = 6\n```",
      "| Classes held | Most you can miss at 75% |\n| --- | --- |\n| 12 | 3 |\n| 16 | 4 |\n| 24 | 6 |\n| 30 | 7 |",
      "At 30 classes the arithmetic gives 7.5, and you round down to 7: miss 7 and you attended 23 of 30, or 76.7%; miss 8 and you attended 22 of 30, or 73.3%, which is below the line. If your rule is 70%, use 0.30 instead of 0.25. Always round the allowance down, never up.",
      "## Why a course with fewer classes is riskier",
      "A course with two classes a week over 12 teaching weeks has about 24 classes, so you can miss about 6. A course that meets once a week has about 12 classes and allows only 3 absences. Each missed class in a once-a-week course costs a larger slice of your allowance, and one missed week early in the semester leaves you very little room later. Treat once-a-week courses and short courses as the ones to protect.",
      "## Do not guess the total number of classes",
      "You often do not know in September how many classes will be held. Estimate with your timetable: classes per week multiplied by the number of teaching weeks in your academic calendar. Public holidays, strikes and lecturer absences can reduce the total, which usually lowers your allowance by a whole number, so keep a one-absence buffer instead of using your allowance down to the last class.",
      "## A simple tracking routine",
      "- **Record every class the same day.** Write present or absent, with the date, for each course. A notes app or a notebook works. Consistency matters more than the tool.\n- **Keep a running count.** Next to each course, write absences used and absences allowed, for example 2 of 6.\n- **Review weekly.** On the same day each week, check which courses are closest to their limit.\n- **Set a red line.** When you are one absence away from the limit, treat the course as non-negotiable until the end of the semester.\n- **Keep evidence.** If you miss a class for a medical reason or an official activity, keep the report or letter. Rules for excused absences vary, so ask your lecturer or department how to submit it.",
      "## Check your record with the lecturer",
      "Attendance is often recorded on sheets that students sign. Mistakes happen: a missed signature, a sheet that was not passed round, or a name entered under the wrong course. Ask the lecturer or course representative to confirm your count a few weeks into the semester, not in exam week, so that errors can be corrected while people still remember what happened.",
      "Never sign for another student and never ask someone to sign for you. It is academic misconduct, and the penalty is usually far worse than the absence.",
      "## Digital check-in",
      "Some classes now use QR check-in, where the course rep displays a code that students scan. If your course rep has set this up in StudiByte, read [QR class attendance in StudiByte](/guides/qr-class-attendance-studibyte) to see how check-in and receipts work.",
      "## If you are already short",
      "If you realise you are close to or below the limit, speak to the lecturer or course adviser straight away. Be honest about the reasons, bring any evidence and ask what options exist. Some institutions allow appeals or consider documented circumstances, and others do not, so ask rather than assume. Meanwhile, attend every remaining class so the gap does not grow."
    ]
  },
  {
    "slug": "qr-class-attendance-studibyte",
    "title": "QR Class Attendance in StudiByte: Students and Course Reps",
    "description": "How QR check-in works in StudiByte: becoming an approved course rep, showing the daily code, scanning, receipts, the check-in window and what to do when a scan fails.",
    "category": "Using StudiByte",
    "published": "2026-11-28",
    "updated": "2026-11-28",
    "content": [
      "StudiByte has a QR attendance feature for classes. A course representative shows a QR code for the day's class, students scan it with their phones, and each check-in produces a receipt. This guide explains how the feature works for both students and course reps, including the rules that decide whether a scan is accepted.",
      "## How it works at a glance",
      "- A **course rep** requests access, and an admin approves it.\n- The rep adds the course with its code, name and usual class times.\n- For each class day, the app generates a **daily QR code** for that course.\n- Students open **Scan Class QR** and point their camera at the code.\n- A successful scan creates a **receipt**, and the matching class is marked as attended in the student's attendance tracker.",
      "## For students",
      "### Scanning a code",
      "Open StudiByte, go to the Home page and choose Scan Class QR. Tap Start scanning, allow camera access if your browser asks, and point the camera at the code your course rep is showing. If the code was shared as a link, you will see a confirmation step before the check-in is submitted.",
      "If the camera does not work, perhaps because permission was denied or your browser cannot open it, there is an option to paste the code or link instead. You can also allow camera access in your browser settings and try again.",
      "### What you get after a successful scan",
      "You see an attendance receipt with the course, your name, the date and time of check-in, the method (QR verified) and a receipt ID. It also tells you whether your attendance tracker was updated. For the tracker to update, the rep's course code needs to match the code in your own timetable, so if it did not sync, check that the two codes are the same.",
      "### Rules that decide whether a scan is accepted",
      "- **Time window.** Check-in opens 15 minutes before the class start time and closes 30 minutes after the class end time, unless the rep changed the window for that day.\n- **One day only.** Each code is valid for the single day it was made for. A photo of an old code will not work.\n- **Open session.** A rep can close check-in, in which case scans are refused until it is reopened.\n- **One check-in per student.** If you scan again, the app shows your existing receipt instead of creating a second one.\n- **One account per phone.** If a phone has already been used to check in a different account for the same class, the scan is refused. If it is your own phone, ask your course rep to check you in manually.",
      "## For course reps",
      "### Getting access",
      "From the Scan Class QR page, tap Are you a rep? (it reads Course rep once you are approved). If you have not requested access yet, you can send a request with an optional note, such as the class you represent. An admin reviews every request. The page shows whether you are pending, approved, not approved or removed, and it updates by itself when the status changes.",
      "### Adding a course",
      "Once approved, add a course with its course code, course name, and the usual start and end times. Use the same course code that students use in their timetable, so their trackers update after a scan.",
      "### Running a class",
      "- **Show the code.** Open the course to see today's QR code. Display it on a screen, or print the A4 sheet from the print option and put it up at the venue.\n- **Control the session.** You can close check-in, reopen it, or generate a new code if you need one.\n- **Watch the live roster.** The roster lists who has checked in, with a count of QR check-ins and manual ones.\n- **Check students in manually.** For a student whose phone cannot scan, enter their StudiByte email or @username. This is recorded as Manual so it stays distinct from QR check-ins.",
      "### Keeping the code safe",
      "The printed sheet states that each code is valid only on its date and should not be photographed or forwarded. A code that leaves the room defeats the purpose, so show it during the class rather than sending it to group chats beforehand.",
      "## If a scan fails",
      "- **Too early or too late.** Check the time window above.\n- **Expired code.** Ask the rep for today's code, not a saved one.\n- **Check-in closed.** The rep closed the session. Ask them to reopen it.\n- **Device already used.** The phone was used for another account. Ask the rep for a manual check-in.\n- **Camera problems.** Use the paste option or allow camera access.",
      "## Why it exists",
      "Paper sign-in sheets are easy to forge and hard to audit. QR check-in with a daily code, a time window and a receipt gives students proof that they attended and gives reps a live list instead of a sheet to count later. For how attendance rules work in general, see [class attendance requirements and how to track them](/guides/class-attendance-requirement-how-to-track)."
    ]
  },
  {
    "slug": "study-with-unstable-power-and-limited-data",
    "title": "How to Study with Unstable Power and Limited Data",
    "description": "Practical routines for students who deal with power cuts and expensive data: what to download, what to do offline, how to protect your notes and prepare for exams.",
    "category": "Student life",
    "published": "2026-11-28",
    "updated": "2026-11-28",
    "content": [
      "Good study plans usually assume steady electricity and unlimited internet. Many students have neither. Power cuts interrupt long sessions, and data bundles run out in the middle of a lecture video. You cannot fix the infrastructure, but you can design your routine so that a blackout or a low balance costs you minutes, not days. This guide covers habits that work for most phone-based and laptop-based students.",
      "## Sort your study tasks by what they need",
      "Start by splitting your work into three groups. Treat power and data as scarce resources and spend them only on tasks that need them.",
      "- **Needs neither.** Active recall on paper, solving past questions by hand, rewriting notes, reading printed handouts, explaining topics aloud, making flashcards from paper.\n- **Needs power but not data.** Typing notes, coding exercises, reading downloaded PDFs, watching offline videos, working in spreadsheets.\n- **Needs data.** Downloading new materials, submitting assignments, video calls, searching for answers, syncing notes.",
      "Plan the first group for the hours when the power is most unreliable and keep the others for when you have a charged device or a good connection. A blackout then only interrupts the second and third groups.",
      "## Build a download-once routine",
      "Whenever you have a good connection or Wi-Fi, such as on campus or in a library, download in one batch instead of streaming later:",
      "- Lecture slides, handouts and your course outline for every course this semester.\n- Past question PDFs and the textbook chapters you plan to study this week.\n- Lecture or tutorial videos at the lowest quality that is still readable, since slides and code are legible at low resolution.\n- Offline versions of tools you use, such as documentation or a code editor.",
      "Keep a short list called the download queue. When you meet something you need but cannot download now, add it to the list and clear the list in one session. That stops the constant small data spends that add up.",
      "## Protect your data balance",
      "- **Set a weekly data budget.** Divide your monthly bundle by four and check your balance twice a week.\n- **Turn off autoplay and background updates.** Video apps and app stores can use data without you noticing.\n- **Use data-saver modes.** Most phones and browsers have one.\n- **Check for off-peak bundles.** Some providers sell cheaper night or weekend plans. If yours does, schedule big downloads for those hours.\n- **Prefer text to video.** A textbook chapter or written tutorial often costs far less data than a video on the same topic.",
      "## Make blackouts less costly",
      "- **Charge before you start.** Make charging your phone, power bank and laptop part of your daily routine, so you begin sessions with a full battery.\n- **Lower the screen brightness** and close apps you are not using to stretch the battery.\n- **Save often.** Use auto-save, and in programs without it, save every few minutes. For code, copy your work somewhere else regularly.\n- **Keep a paper plan.** Write your timetable and the day's top three tasks on paper, so a dead phone does not erase your plan.\n- **Switch tasks, do not stop.** When the power goes, move to a paper task from the first group instead of waiting for it to return.",
      "## Back up your notes",
      "Lost notes can cost more than lost hours. Keep at least two copies of anything important. Photograph handwritten notes before exams, store files on both your device and an online account, and sync when you have a connection. Name files clearly, for example with the course code and topic, so you can find them quickly when you are short of time.",
      "## Exam-week preparation",
      "- Charge power banks and keep one in your bag.\n- Print or hand-copy a one-page summary for each course so you can revise without a screen.\n- Download all remaining materials at least a week before the exams, not the night before.\n- Buy a data bundle early enough for any online registration or result checking you need to do.\n- Use a paper timetable for the exam period.",
      "## Plan around your own pattern",
      "The best hours for screen work depend on your area, so notice for a week when power and network are most reliable and plan around that pattern. A typical split is screen-based work when power is steady, paper-based recall and past questions when it is not, and a short syncing and download session whenever you get a good connection. The principle is to match the task to the resource you have at that time. If you want a weekly structure to build this into, use [build a weekly study timetable](/guides/build-a-weekly-study-timetable)."
    ]
  },
  {
    "slug": "student-budget-naira-monthly-plan",
    "title": "A Simple Monthly Budget for Nigerian Students (₦ Example)",
    "description": "A step-by-step method for planning a monthly allowance in naira, handling irregular costs like handouts and printing, and tracking spending without a complicated app.",
    "category": "Student life",
    "published": "2026-11-28",
    "updated": "2026-11-28",
    "content": [
      "Most student money problems are not about how much you receive but about the days between receiving it and the next payment. A budget is just a plan for those days. This guide gives you a method you can run in a notebook: list what you receive, cover the fixed costs first, split the rest into weekly amounts and keep a small buffer for surprises.",
      "The naira amounts below are examples to show the arithmetic. They are not price quotes, and your own costs will differ by city, school and lifestyle. This is general budgeting guidance, not personalised financial advice.",
      "## Step 1: List what you will receive",
      "Write down every source of money for the month: allowance, stipend, scholarship or bursary, and any income from side work. If the amounts vary, use the lowest realistic figure so you do not plan around money that may not arrive.",
      "## Step 2: Cover fixed costs first",
      "Fixed costs are the same each month or are unavoidable: rent or hostel instalments, a transport pass if you have one, a data plan and any regular contributions. Subtract them from your income before you plan anything else.",
      "## Step 3: Estimate predictable irregular costs",
      "Printing, photocopied handouts, textbooks, project materials and exam-related fees are not monthly, but they are predictable. Estimate each semester's total and divide it by the number of months. If handouts and printing usually cost about ₦12,000 across a four-month semester, set aside ₦3,000 a month so the cost does not arrive as a shock.",
      "## Step 4: Split the rest into categories",
      "Here is an example for a student who plans with a ₦40,000 month. The numbers are for illustration only.",
      "| Category | Amount (₦) |\n| --- | --- |\n| Food | 18,000 |\n| Transport | 6,000 |\n| Data and airtime | 4,000 |\n| Printing and handouts | 3,000 |\n| Personal items | 3,000 |\n| Savings and buffer | 3,000 |\n| Emergency fund | 3,000 |\n| Total | 40,000 |",
      "## Step 5: Turn monthly amounts into weekly envelopes",
      "A monthly number is hard to feel, and a weekly one is easier. In the example, ₦18,000 for food is ₦4,500 a week. Set that amount aside at the start of each week, either as cash in an envelope or in a separate wallet in a banking app, and treat it as your limit. When the weekly food money is gone, you eat from what you planned, not from next week's money.",
      "Weeks do not divide perfectly into months, so keep the last few days of each month as a small reserve rather than allocating every naira.",
      "## Step 6: Track in two minutes a day",
      "Each evening, write down what you spent and which category it belongs to. You are not trying to be perfect. You are trying to see patterns. After two weeks, compare the totals with your plan. The category that overshoots most is where you adjust, and it is usually small repeated spending rather than one big item.",
      "## Rules that make budgets survive",
      "- **Pay yourself first.** Move the savings and emergency amounts aside as soon as money arrives.\n- **Use a 24-hour rule for non-essential purchases.** Wait a day before buying anything you did not plan for. Many wants fade.\n- **Do not budget at 100%.** Keep a small cushion for things you cannot predict.\n- **Be very cautious with instant-loan apps.** They can carry high charges and aggressive recovery tactics. If you must borrow, prefer a trusted person and agree on a repayment date.\n- **Review monthly.** After each month, adjust the next plan based on what really happened, not what you hoped.",
      "## When money runs short mid-month",
      "If you are short before the next payment, cut flexible categories first: personal items, extra data, outings. Protect food, transport to classes and exam-related costs. Tell someone you trust early, because asking for a small bridge on day 20 is easier than facing an emergency on day 28. Then review what caused the gap so the next plan covers it.",
      "## Make it part of your weekly review",
      "Budgeting is a skill, like timetabling. The weekly review habit that keeps your study on track can also keep your spending on track, so put a five-minute money check next to your weekly study review. See [build a weekly study timetable](/guides/build-a-weekly-study-timetable) for a planning routine you can extend."
    ]
  },
  {
    "slug": "how-to-use-past-questions",
    "title": "How to Use Past Questions to Study Smarter",
    "description": "A method for using past exam questions to find weak topics, spot patterns in how a course is examined, and practise under exam conditions without memorising answers.",
    "category": "Study skills",
    "published": "2026-11-28",
    "updated": "2026-11-28",
    "sources": [
      {
        "label": "Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. Psychological Science, 17(3), 249-255."
      },
      {
        "label": "Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students' learning with effective learning techniques. Psychological Science in the Public Interest, 14(1), 4-58."
      }
    ],
    "content": [
      "Past questions are one of the most useful study resources a student can have, and one of the most misused. Used well, they show you how a course is examined, which topics carry the most marks and where your own understanding breaks down. Used badly, they become a list of answers to memorise that may never appear again. This guide shows a method for the first approach.",
      "## Where to get legitimate past questions",
      "Ask your course representative, your department or the library, and senior students who still have their own copies. Use questions that were legitimately released or shared. Anything sold as a leaked or guaranteed exam paper is malpractice and a trap: it can lead to serious disciplinary action, and the questions are frequently fake. A real past paper never promises that questions will repeat.",
      "## Step 1: Check what has changed",
      "Compare the past papers with the current course outline. Topics may have been added, removed or reordered since those papers were set, and the lecturer may be different. Mark topics that are no longer on the syllabus so you do not waste time on them.",
      "## Step 2: Build a topic frequency table",
      "Go through several years of papers and tally which topic each question tests. This turns a pile of papers into a map. The example below is for an imaginary database course:",
      "| Topic | 2021 | 2022 | 2023 | 2024 | Times asked |\n| --- | --- | --- | --- | --- | --- |\n| Normalisation | Yes | Yes | No | Yes | 3 |\n| SQL joins | Yes | Yes | Yes | Yes | 4 |\n| ER diagrams | No | Yes | Yes | No | 2 |\n| Transactions | No | No | Yes | Yes | 2 |",
      "A topic that appears every year is a strong candidate, but treat the table as a guide to where marks usually are, not a promise. Lecturers rotate topics, so low-frequency topics can still appear.",
      "## Step 3: Attempt first, then study",
      "Before revising a topic, try a past question on it with your notes closed. Your attempt shows what you actually know, and the gap tells you what to study. This is retrieval practice, the same principle as in [active recall for coding students](/guides/active-recall-for-coding).",
      "## Step 4: Practise under exam conditions",
      "Once a week during revision, pick a full paper and sit it with the same time limit, no notes and no phone. This trains time management and shows whether you can write complete answers under pressure, which is different from understanding a topic while you read about it.",
      "## Step 5: Mark honestly",
      "Compare your answers with your lecture notes, the textbook and, where possible, a lecturer's marking guide or feedback. Give yourself marks the way an examiner would: partial credit for correct steps, none for guessing. For each lost mark, write the reason in one of four categories: did not know, knew but forgot, misread the question, or ran out of time. The categories show what to fix: knowledge, memory, exam technique or pacing.",
      "## Step 6: Learn the question styles",
      "Notice how questions are phrased. Is the paper mostly objective questions, calculations, short explanations or long essays? Do questions ask you to define, compare, calculate or evaluate? Practise those formats, because writing a good definition and writing a good evaluation are different skills.",
      "## Do not memorise answers",
      "Memorised answers fail when a question is reworded. For every past question, make sure you can explain why the answer is correct and could solve a variation. If you can change one number or condition and still solve it, you understand the idea, and you are ready for a reworded question.",
      "## Fit past questions into a revision plan",
      "Past questions work best at specific points. In the early weeks, use them to find the topics you do not know. In the middle weeks, use them for targeted practice. In the last weeks, use full timed papers. The [four-week exam revision plan](/guides/four-week-exam-revision-plan) shows where each of these fits.",
      "## Common mistakes",
      "- Studying only the topics that repeated and ignoring the rest.\n- Reading the answers before attempting the questions.\n- Practising only untimed, so time pressure is a surprise in the exam.\n- Using unreliable or paid 'leaked' papers.\n- Skipping the marking step, which is where most of the learning happens."
    ]
  },
  {
    "slug": "recover-from-a-bad-semester-cgpa",
    "title": "How to Recover from a Bad Semester: CGPA Plan",
    "description": "How much one weak semester really moves your CGPA, how to calculate the GPA you need from here, and a practical plan for rebuilding without burning out.",
    "category": "Grades & GPA",
    "published": "2026-11-28",
    "updated": "2026-11-28",
    "sources": [
      {
        "label": "Your institution's student handbook or academic regulations (the authoritative source for your grading scale, rounding rules and classification)."
      }
    ],
    "content": [
      "A bad semester feels like a verdict on your whole degree. It is not. It is a number that you can measure, understand and plan around. This guide shows how much a weak semester really changes your CGPA, how to calculate the average you need from now on, and how to build a recovery plan that is realistic. The examples use the 5-point scale, and the same method works on the 4-point scale with the maximum set to 4.00.",
      "## How much one bad semester moves your CGPA",
      "The effect of a semester depends on how many units you have already completed, so the same bad semester does less damage later. Take a student with a 4.00 CGPA who then gets a 2.50 GPA in a 20-unit semester, which is 50 quality points:",
      "- After 40 completed units (160 quality points): (160 + 50) ÷ (40 + 20) = 210 ÷ 60 = 3.50, a drop of 0.50.\n- After 100 completed units (400 quality points): (400 + 50) ÷ (100 + 20) = 450 ÷ 120 = 3.75, a drop of 0.25.",
      "Two lessons follow. First, an early bad semester stings more, but you also have more semesters left to repair it. Second, the later you are in your degree, the less any single semester can change your CGPA in either direction, so a recovery plan needs to start earlier than you think.",
      "## Calculate the average you need from here",
      "Use the same logic as in the [CGPA guide](/guides/how-to-calculate-cgpa-nigeria). Let your current CGPA be C over U completed units, with N units still to take and a target final CGPA of T. The average GPA you need over the remaining units is:",
      "```\nrequired average GPA = (T × (U + N) − C × U) ÷ N\n```",
      "Example: you have completed 100 units with a CGPA of 3.20 and have 60 units left. Here is what each target requires:",
      "| Target final CGPA | Average GPA needed over the remaining 60 units |\n| --- | --- |\n| 3.50 | 4.00 |\n| 3.60 | 4.27 |\n| 3.70 | 4.53 |\n| 3.80 | 4.80 |\n| 3.90 | 5.07 (not possible on a 5-point scale) |",
      "This table is useful because it replaces a vague worry with a decision. A 3.50 needs a steady 4.00 average, which is demanding but realistic with good grades. A 3.80 needs close to straight As, which is far less likely. The last row is out of reach, so a better goal is the highest class you can reach. On the common 5-point bands, 3.50 is the lower edge of Second Class Upper, which makes it a sensible target because it sits on a boundary. Class bands vary between institutions, so check yours.",
      "## Diagnose before you plan",
      "Do not start by promising to work harder. Find out what actually went wrong, because different causes need different fixes.",
      "- **Attendance and engagement.** Did you miss classes or fall behind early? See [class attendance requirements](/guides/class-attendance-requirement-how-to-track).\n- **Method.** Did you mostly re-read notes? Retrieval practice and past questions work better, as shown in [how to use past questions](/guides/how-to-use-past-questions).\n- **Time and workload.** Did a heavy unit load, work or travel leave no time? Use a [weekly timetable](/guides/build-a-weekly-study-timetable).\n- **Fundamentals.** Is a gap from an earlier course holding you back?\n- **Health, money or family problems.** These are real causes, not excuses. They need support, not just a timetable.",
      "Write down the one or two causes that explain most of the lost marks. Those are what your plan has to fix.",
      "## Build the recovery plan",
      "1. **Set a target using the table above.** Pick a realistic target, ideally at a degree-class boundary.\n2. **Weight effort by credit units.** A 4-unit course affects your GPA twice as much as a 2-unit course, so give it more study time and attention.\n3. **Change two things, not ten.** Choose the two changes that address your diagnosed causes, for example attending every class and doing a weekly set of past questions. Keep those habits for the whole semester.\n4. **Clear carry-overs early.** Check how retakes are counted using [carry-over courses and your CGPA](/guides/carry-over-courses-and-cgpa).\n5. **Review every week.** Compare what you planned with what you did and adjust. A plan that you review survives, and a plan that you only write does not.\n6. **Talk to people.** Meet your course adviser or level adviser, ask lecturers about weak topics, and consider a study partner who is doing well in the courses you struggle with.",
      "## Pace yourself",
      "Recovery is slower than the damage feels. One strong semester will not erase a weak one, but three consistent ones can change the picture a lot. Protect sleep, meals and some rest, because a plan that burns you out in week five does not help your CGPA.",
      "## If something serious affected your semester",
      "If illness, bereavement or another serious problem hurt your results, ask your department or student affairs office what options exist, such as official consideration or deferment. Policies and deadlines differ, and they are usually time-limited, so ask early. If the stress is affecting your wellbeing, speak to a counsellor or someone you trust as well."
    ]
  }
];
