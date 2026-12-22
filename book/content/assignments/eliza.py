# /// script
# requires-python = ">=3.11"
# dependencies = ["marimo", "marimo-grader-client", "mograder"]
# ///

import marimo

__generated_with = "0.25.2"
app = marimo.App()


@app.cell
def _():
    import marimo as mo

    return (mo,)


@app.cell
def _():
    from marimo_grader_client import Grader

    g = Grader()
    return (g,)


@app.cell
def _(g):
    g.signin_button()
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    # Assignment 1: Building the ELIZA Chatbot

    **Course:** PSYC 51.17 - Models of Language and Communication
    **Deadline:** January 25, 2027 at 11:59 PM EST

    ---

    ## Overview

    In this assignment, you will build a simplified version of ELIZA, one of the earliest programs to mimic human conversation. Created by Joseph Weizenbaum at MIT in 1964-1966, ELIZA was designed to simulate a session with a non-directive (Rogerian) psychotherapist using simple pattern matching and string manipulation.

    Please refer to the [full assignment instructions](https://contextlab.github.io/llm-course/assignments/assignment-1/) for detailed requirements and grading rubric.

    ---

    ## Table of Contents

    1. [Setup and Data Loading](#1-setup-and-data-loading)
    2. [Part 1: Implementation](#2-part-1-implementation-40)
    3. [Part 2: Analysis and Exploration](#3-part-2-analysis-and-exploration-25)
    4. [Part 3: Reflection](#4-part-3-reflection-10)
    5. [Part 4: Extensions (Optional)](#5-part-4-extensions-optional-bonus)
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 1. Setup and Data Loading

    First, let's download the instructions file that contains ELIZA's rules.
    """)
    return


@app.cell
def _():
    # Download the instructions file
    import urllib.request
    import os

    instructions_url = 'https://raw.githubusercontent.com/ContextLab/eliza-llm-course/main/instructions.txt'
    instructions_path = 'instructions.txt'

    if not os.path.exists(instructions_path):
        print("Downloading instructions.txt...")
        urllib.request.urlretrieve(instructions_url, instructions_path)
        print("Download complete.")
    else:
        print("instructions.txt already exists.")
    return (instructions_path,)


@app.cell
def _(instructions_path):
    # Preview the first 50 lines of the instructions file
    with open(instructions_path, 'r') as f:
        lines = f.readlines()[:50]
        for line in lines:
            print(line, end='')
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 2. Part 1: Implementation (40%)

    Implement your ELIZA chatbot below. Your implementation should include:

    1. **Rule parsing**: Read and parse `instructions.txt`
    2. **Pre-substitutions**: Normalize input before matching
    3. **Synonym handling**: Treat synonymous words equivalently
    4. **Pattern matching**: Match input to decomposition rules
    5. **Response generation**: Use reassembly rules to generate responses
    6. **Post-substitutions**: Fix pronouns in responses
    7. **Conversation loop**: Handle greetings, quit commands, and defaults
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 2.1 Parse the Instructions File

    Write code to parse `instructions.txt` and extract:
    - Initial/final messages
    - Pre-substitutions
    - Post-substitutions
    - Synonyms
    - Keywords with decomposition/reassembly rules
    - Quit words
    """)
    return


@app.function
def parse_instructions(filepath):
    """
    Parse the ELIZA instructions file.
    
    Args:
        filepath: Path to instructions.txt
        
    Returns:
        Dictionary containing:
        - 'initial': List of greeting messages
        - 'final': List of goodbye messages
        - 'quit': List of quit words
        - 'pre': Dict of pre-substitutions
        - 'post': Dict of post-substitutions
        - 'synon': Dict mapping words to their synonym groups
        - 'keys': Dict of keywords with their rules
    """
    # TODO: Implement this function
    pass


@app.cell
def _(instructions_path, mo):
    # Parse the instructions
    rules = parse_instructions(instructions_path)
    mo.stop(rules is None, mo.md("**Complete `parse_instructions` first.** This cell runs once it returns your rules."))

    # Verify parsing worked
    print(f"Loaded {len(rules.get('initial', []))} initial messages")
    print(f"Loaded {len(rules.get('final', []))} final messages")
    print(f"Loaded {len(rules.get('pre', {}))} pre-substitutions")
    print(f"Loaded {len(rules.get('post', {}))} post-substitutions")
    print(f"Loaded {len(rules.get('keys', {}))} keywords")
    return (rules,)


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 2.2 Implement Substitutions
    """)
    return


@app.function
def apply_substitutions(text, substitutions):
    """
    Apply word-level substitutions to text.
    
    Args:
        text: Input string
        substitutions: Dict mapping words to replacements
        
    Returns:
        Text with substitutions applied
    """
    # TODO: Implement this function
    pass


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 2.3 Implement Pattern Matching
    """)
    return


@app.function
def match_pattern(text, pattern):
    """
    Match text against a decomposition pattern with wildcards (*).
    
    Args:
        text: Input text (normalized)
        pattern: Decomposition pattern (e.g., "* i am *")
        
    Returns:
        List of captured groups if match, None otherwise
    """
    # TODO: Implement this function
    pass


@app.function
def find_best_keyword(text, keywords):
    """
    Find the highest-priority keyword in the text.
    
    Args:
        text: User input
        keywords: Dict of keyword rules with priorities
        
    Returns:
        Tuple of (keyword, rule) or (None, None)
    """
    # TODO: Implement this function
    pass


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 2.4 Implement Response Generation
    """)
    return


@app.function
def generate_response(text, rules):
    """
    Generate an ELIZA response to user input.
    
    Args:
        text: User input
        rules: Parsed rules dictionary
        
    Returns:
        Response string
    """
    # TODO: Implement this function
    # 1. Apply pre-substitutions
    # 2. Find matching keyword
    # 3. Match decomposition pattern
    # 4. Select reassembly rule
    # 5. Apply post-substitutions
    # 6. Return response
    pass


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 2.5 Implement the Conversation Loop
    """)
    return


@app.function
def chat(rules):
    """
    Run the ELIZA conversation loop.
    
    Args:
        rules: Parsed rules dictionary
    """
    import random
    
    # Print greeting
    print("ELIZA:", random.choice(rules['initial']))
    
    while True:
        # Get user input
        user_input = input("You: ").strip().lower()
        
        # Check for quit
        if user_input in rules.get('quit', ['bye', 'quit', 'exit']):
            print("ELIZA:", random.choice(rules['final']))
            break
        
        # Generate and print response
        response = generate_response(user_input, rules)
        print("ELIZA:", response)


@app.cell
def _(mo, rules):
    # Talk to your ELIZA here once generate_response works
    mo.stop(generate_response("hello", rules) is None, mo.md("**Complete `generate_response` first.** A chat box appears here once it returns a reply."))
    mo.ui.chat(lambda messages, config: generate_response(messages[-1].content, rules))
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 3. Part 2: Analysis and Exploration (25%)

    Test your ELIZA on at least 5 different conversation scenarios and analyze the results.
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 3.1 Conversation Testing

    Create a function to run automated conversations and record transcripts.
    """)
    return


@app.cell
def _():
    def test_conversation(inputs, rules):
        """
        Run a scripted conversation and return the transcript.
    
        Args:
            inputs: List of user inputs
            rules: Parsed rules dictionary
        
        Returns:
            List of (user_input, eliza_response) tuples
        """
        transcript = []
        for user_input in inputs:
            response = generate_response(user_input, rules)
            transcript.append((user_input, response))
        return transcript

    def print_transcript(transcript, title="Conversation"):
        """Pretty print a conversation transcript."""
        print(f"\n{'='*50}")
        print(f"{title}")
        print('='*50)
        for user, eliza in transcript:
            print(f"You: {user}")
            print(f"ELIZA: {eliza}")
            print()

    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Test Scenario 1: Typical Therapy Session
    """)
    return


@app.cell
def _():
    # TODO: Create and analyze a therapy-style conversation
    therapy_inputs = [
        "I feel sad today",
        "I think my family doesn't understand me",
        "I dreamed about my mother last night",
        "She was angry at me in the dream",
        "I don't know what it means"
    ]

    # transcript = test_conversation(therapy_inputs, rules)
    # print_transcript(transcript, "Therapy Session")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    **Analysis:** (Write your analysis of this conversation here)
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Test Scenario 2: Technical/Factual Questions
    """)
    return


@app.cell
def _():
    # TODO: Create and analyze a technical conversation
    technical_inputs = [
        # Add your test inputs here
    ]
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Test Scenario 3: Casual Conversation
    """)
    return


@app.cell
def _():
    # TODO: Create and analyze a casual conversation
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Test Scenario 4: Adversarial Testing
    """)
    return


@app.cell
def _():
    # TODO: Try to "break" ELIZA with unusual inputs
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Test Scenario 5: Emotional Depth
    """)
    return


@app.cell
def _():
    # TODO: Explore a single topic in depth
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 3.2 ELIZA Effect Analysis

    Reflect on the psychological aspects of interacting with ELIZA.
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    **When does ELIZA feel human?**

    (Write your analysis here)

    **When does the illusion break?**

    (Write your analysis here)

    **Modern parallels:**

    (Write your analysis here)
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 3.3 Pattern Analysis
    """)
    return


@app.cell
def _():
    # TODO: Analyze which patterns are most effective
    # Which keywords have highest priority?
    # What patterns are missing?
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 3.4 Comparison with Modern Chatbots
    """)
    return


@app.cell
def _():
    # TODO: Compare ELIZA with a modern chatbot (ChatGPT, Claude, etc.)
    # Use the same prompts and document the differences
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 4. Part 3: Reflection (10%)

    Write a thoughtful reflection (500-1000 words) addressing the questions below.
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Reflection

    **What is conversation?**

    (Your reflection here - What does ELIZA reveal about the nature of conversation? Can pattern matching alone constitute "conversation"? What's missing from ELIZA that humans have?)

    **Understanding vs. simulation:**

    (Your reflection here - Does ELIZA "understand" anything? What would it take for a system to truly understand language?)

    **The gap to modern AI:**

    (Your reflection here - What are the key limitations of rule-based approaches? What advances enabled modern chatbots?)

    **Ethical implications:**

    (Your reflection here - Should users be informed they're talking to a bot? What are the risks?)
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 5. Part 4: Extensions (Optional Bonus)

    Choose one or more extensions to enhance your ELIZA. Each is worth +1 point, up to +5 in total.
    """)
    return


@app.cell
def _():
    # TODO: Implement optional extensions
    # Options:
    # - Advanced pattern matching with regex
    # - Emotional state tracking
    # - Conversation analytics
    # - Transformer comparison
    # - Hybrid system
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---

    ## Submission Checklist

    Before submitting, verify:

    - [ ] ELIZA implementation is complete and working
    - [ ] All conversation examples are included with analysis
    - [ ] ELIZA effect analysis is thorough and insightful
    - [ ] Modern chatbot comparison is complete with examples
    - [ ] Reflection addresses all required questions (500-1000 words)
    - [ ] Code is well-commented and organized
    - [ ] Notebook runs without errors from top to bottom

    **To submit:** Sign in at the top of this notebook, then press **Submit** below. You can submit again until the deadline.
    """)
    return


@app.cell
def _(g):
    g.submit_button("notebook")
    return


@app.cell
def _(g):
    g.feedback("notebook")
    return


if __name__ == "__main__":
    app.run()
