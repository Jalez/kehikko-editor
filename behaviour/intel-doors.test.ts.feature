Feature: Editor intel doors

  @UC-EDITOR-24
  Scenario: I query symbols and definitions
    When I query symbols and definitions
    Then the project provides navigation targets
