# Guideline to Contribution

Thanks for dropping by. The aim of our docs is to be coherent and clear: every concept introduced in the docs is
followed up with an explanation and supporting links. The audience we aim for is developers, validators, and node
operators.

## Content Writing

When it comes to new content, the first thing to consider is the audience and the level of knowledge required to
understand the content. Write so that each concept is explained, backed up with examples, commands or links that
explain it further. By the end of the article, the reader should understand the topic and know where to go next.

Every value in the docs must match the chain: chain IDs, denoms, parameters, commands, flags and addresses. Check them
against the [SteemVM source code](https://github.com/blazeapps007/SteemVirtualMachine-EVM) or the live chain before
publishing. Network values that appear on many pages live in `customFields.project` in `docusaurus.config.js`; use
`<ProjectValue keyword="..." />` instead of hardcoding them.

These key questions will help maintain the standard as you work on new or existing pages:

1. Can I concisely explain the topic in a few sentences or a few paragraphs as the introduction?
2. Can I use examples (commands, code, links) to illustrate my point?
3. Can I further the learning of my readers with additional content?
4. Are there any hands-on exercises I can use to further strengthen this learning?
5. Does the content fit correctly in its surroundings? For example, content explaining Key Management belongs in the
Protocol -> Concepts section because both the Develop and Validate sections use this reference.
6. Can I cross-link my article to other sections of the docs so that others can easily discover this new information?

## Process

The process to contribute is simple. Make sure you have a GitHub account and have the repository cloned. Any changes
should be made in the form of a Pull Request. Make sure to use descriptive titles and descriptions to aid in the review
process. Code changes to the protocol itself belong in the
[SteemVM repo](https://github.com/blazeapps007/SteemVirtualMachine-EVM/); submit the matching docs change at the same
time.

## Contact Us

If you need any assistance or have any questions, open an issue in this repository or in the
[SteemVM repo](https://github.com/blazeapps007/SteemVirtualMachine-EVM/issues).
