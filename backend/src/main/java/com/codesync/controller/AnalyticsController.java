package com.codesync.controller;

import com.codesync.model.ExecutionHistory;
import com.codesync.model.User;
import com.codesync.model.UserAnalytics;
import com.codesync.repository.ExecutionHistoryRepository;
import com.codesync.repository.UserAnalyticsRepository;
import com.codesync.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.format.TextStyle;
import java.util.*;

@RestController
@RequestMapping("/api/v1/analytics")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class AnalyticsController {

    private final UserRepository userRepository;
    private final UserAnalyticsRepository analyticsRepository;
    private final ExecutionHistoryRepository executionHistoryRepository;

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> getMyAnalytics(Authentication authentication) {
        String username = authentication.getName();
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found"));

        UserAnalytics analytics = analyticsRepository.findByUserId(user.getId())
                .orElseGet(() -> analyticsRepository.save(UserAnalytics.builder()
                        .user(user)
                        .activeDaysStreak(1)
                        .totalProblemsSolved(0)
                        .totalSessionsJoined(0)
                        .totalTimeSpentSeconds(0)
                        .javaExecutionsCount(0)
                        .pythonExecutionsCount(0)
                        .cppExecutionsCount(0)
                        .jsExecutionsCount(0)
                        .build()));

        List<ExecutionHistory> executions = executionHistoryRepository.findByUserIdOrderByCreatedAtDesc(user.getId());

        // Build weekly activity counts for the last 7 days
        LocalDate today = LocalDate.now();
        Map<LocalDate, Integer> dailyCounts = new LinkedHashMap<>();
        for (int i = 6; i >= 0; i--) {
            dailyCounts.put(today.minusDays(i), 0);
        }
        for (ExecutionHistory exec : executions) {
            if (exec.getCreatedAt() != null) {
                LocalDate date = exec.getCreatedAt().toLocalDate();
                if (dailyCounts.containsKey(date)) {
                    dailyCounts.put(date, dailyCounts.get(date) + 1);
                }
            }
        }
        List<Map<String, Object>> weeklyActivity = new ArrayList<>();
        for (Map.Entry<LocalDate, Integer> entry : dailyCounts.entrySet()) {
            DayOfWeek dow = entry.getKey().getDayOfWeek();
            Map<String, Object> point = new HashMap<>();
            point.put("name", dow.getDisplayName(TextStyle.SHORT, Locale.ENGLISH));
            point.put("count", entry.getValue());
            weeklyActivity.add(point);
        }

        // Compute language breakdown percentages
        int py = analytics.getPythonExecutionsCount();
        int js = analytics.getJsExecutionsCount();
        int java = analytics.getJavaExecutionsCount();
        int cpp = analytics.getCppExecutionsCount();
        int totalExecs = py + js + java + cpp;

        List<Map<String, Object>> languageBreakdown = new ArrayList<>();
        languageBreakdown.add(langEntry("Python", totalExecs > 0 ? Math.round((py * 100f) / totalExecs) : 0, "#ec4899"));
        languageBreakdown.add(langEntry("JavaScript", totalExecs > 0 ? Math.round((js * 100f) / totalExecs) : 0, "#3b82f6"));
        languageBreakdown.add(langEntry("Java", totalExecs > 0 ? Math.round((java * 100f) / totalExecs) : 0, "#a855f7"));
        languageBreakdown.add(langEntry("C++", totalExecs > 0 ? Math.round((cpp * 100f) / totalExecs) : 0, "#10b981"));

        Map<String, Object> response = new HashMap<>();
        response.put("activeDaysStreak", analytics.getActiveDaysStreak());
        response.put("totalProblemsSolved", analytics.getTotalProblemsSolved());
        response.put("totalExecutions", totalExecs);
        response.put("totalSessionsJoined", analytics.getTotalSessionsJoined());
        response.put("totalTimeSpentSeconds", analytics.getTotalTimeSpentSeconds());
        response.put("weeklyActivity", weeklyActivity);
        response.put("languageBreakdown", languageBreakdown);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/me/executions")
    public ResponseEntity<List<Map<String, Object>>> getMyExecutions(Authentication authentication) {
        String username = authentication.getName();
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found"));

        List<ExecutionHistory> executions = executionHistoryRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
        List<Map<String, Object>> result = new ArrayList<>();
        int limit = Math.min(executions.size(), 25);
        for (int i = 0; i < limit; i++) {
            ExecutionHistory exec = executions.get(i);
            Map<String, Object> map = new HashMap<>();
            map.put("id", exec.getId());
            map.put("language", exec.getLanguage());
            map.put("status", exec.getStatus());
            map.put("output", exec.getOutput());
            map.put("executionTimeMs", exec.getExecutionTimeMs());
            map.put("createdAt", exec.getCreatedAt());
            result.add(map);
        }
        return ResponseEntity.ok(result);
    }

    private Map<String, Object> langEntry(String name, int value, String color) {
        Map<String, Object> entry = new HashMap<>();
        entry.put("name", name);
        entry.put("value", value);
        entry.put("color", color);
        return entry;
    }
}
