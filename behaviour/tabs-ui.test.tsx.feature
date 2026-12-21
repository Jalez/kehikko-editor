Feature: Editor tabs ui

  @UC-EDITOR-10
  Scenario: I double-click a preview
    When I double-click a preview
    Then the tab becomes permanent

  @UC-EDITOR-11
  Scenario: I close an edited tab
    When I close an edited tab
    Then the editor offers to save or discard

  @UC-EDITOR-12
  Scenario: I reopen the editor
    When I reopen the editor
    Then my tabs and selection return

  @UC-EDITOR-13
  Scenario: I drop a project file
    When I drop a project file
    Then it opens in the editor

  @UC-EDITOR-14
  Scenario: I invoke the command palette
    When I invoke the command palette
    Then it lists available commands

  @UC-EDITOR-15
  Scenario: I use Ctrl+Tab
    When I use Ctrl+Tab
    Then the previous tab becomes active

  @UC-EDITOR-16
  Scenario: I use Quick Open
    When I use Quick Open
    Then I can open a ranked project result

  @UC-EDITOR-17
  Scenario: I assign my own shortcut
    When I assign my own shortcut
    Then it takes priority over defaults

  @UC-EDITOR-18
  Scenario: I request a definition with multiple targets
    When I request a definition with multiple targets
    Then I can pick a destination

  @UC-EDITOR-19
  Scenario: I search the project
    When I search the project
    Then results are grouped by file and open as previews

  @UC-EDITOR-20
  Scenario: an agent opens multiple files
    When an agent opens multiple files
    Then the tabs show their origin in the background

  @UC-EDITOR-21
  Scenario: an agent asks for focus while I edit
    When an agent asks for focus while I edit
    Then the current edit keeps focus

  @UC-EDITOR-22
  Scenario: an agent closes saved and edited tabs
    When an agent closes saved and edited tabs
    Then the edited tab stays open

  @UC-EDITOR-23
  Scenario: I enter invalid shortcut JSON
    When I enter invalid shortcut JSON
    Then the editor identifies the bad entry
