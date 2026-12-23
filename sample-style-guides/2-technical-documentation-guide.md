# Technical Documentation Guide

Rules for product documentation, help articles, release notes and README files.

## Product terminology

Write "sign in" and "sign out" as verbs. Never write "log in", "login" or "log on" as a verb. As a noun or adjective, write "sign-in": "Enter your sign-in details." Never write "login page"; write "sign-in page".

Write "set up" as a verb and "setup" as a noun or adjective: "Set up your account" and "the setup wizard".

Write "select" for choosing an item in a menu or list. Do not write "click on". Write "click" only for buttons and links. Write "enter" for typing text into a field, not "input" as a verb.

Write "app" in running text. Write "application" only in formal or legal contexts. Write "dropdown" as one word. Write "checkbox" as one word.

## Writing procedures

Number the steps in a procedure. Start each step with an imperative verb: "Open the Settings menu." Do not start steps with "You should" or "The user should". Put one action in each step. Say where the action happens before the action itself: "In the sidebar, select Projects."

State the result after a step when it is not obvious: "The file uploads and a green check mark appears."

## Warnings and notes

Use "Note" for helpful extra information. Use "Important" for things that could cause data loss or downtime. Do not stack more than one warning at a time. Put the warning before the step it applies to, never after.

## Code and commands

Put commands, file names, field names and code in monospace formatting. Use `code font` for values the reader types, and italics for placeholders such as *your-project-name*. Show the full command, including flags, rather than describing it in words. Never include real passwords, API keys or tokens in examples; use obvious placeholders such as `YOUR_API_KEY`.

## Error messages

Say what happened and what to do next. Do not blame the reader. Write "We couldn't save your changes. Check your connection and try again." Never write "You entered an invalid value" or "Illegal operation." Do not use the word "please" more than once in an error message, and do not use "oops" or "uh-oh".

## Release notes

Start each entry with the user benefit, not the internal change: "Exports now finish twice as fast" instead of "Refactored export worker." Group entries under New, Improved and Fixed. Use past tense for fixes and present tense for new features.
