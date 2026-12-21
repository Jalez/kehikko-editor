Feature: Editor render

  @UC-EDITOR-1
  Scenario: I point at a file on the canvas
    When I point at a file on the canvas
    Then the editor opens a clean copy

  @UC-EDITOR-2
  Scenario: I edit a file
    When I edit a file
    Then Save becomes available

  @UC-EDITOR-3
  Scenario: a save fails
    When a save fails
    Then my edit remains with the failure message

  @UC-EDITOR-4
  Scenario: I open a read-only file
    When I open a read-only file
    Then the editor identifies its owner

  @UC-EDITOR-5
  Scenario: I restore an unsaved file
    When I restore an unsaved file
    Then the project draft returns

  @UC-EDITOR-6
  Scenario: I reopen with Wrap lines enabled
    When I reopen with Wrap lines enabled
    Then the saved preference applies
