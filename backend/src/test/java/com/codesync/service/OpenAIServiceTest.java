package com.codesync.service;

import com.codesync.dto.AIQueryRequest;
import com.codesync.dto.AIQueryResponse;
import com.codesync.repository.AISuggestionRepository;
import com.codesync.repository.RoomRepository;
import com.codesync.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
public class OpenAIServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private RoomRepository roomRepository;

    @Mock
    private AISuggestionRepository aiSuggestionRepository;

    @InjectMocks
    private OpenAIService openAIService;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(openAIService, "apiKey", "mock-key");
    }

    @Test
    void testChatQuery_IncludesQuestionInDemoResponse() {
        when(userRepository.findByUsername("dev")).thenReturn(Optional.empty());
        AIQueryRequest req = new AIQueryRequest();
        req.setType("CHAT");
        req.setLanguage("python");
        req.setCode("def add(a, b):\n    return a + b");
        req.setAdditionalPrompt("How do I handle None inputs?");

        AIQueryResponse res = openAIService.getAISuggestions("abc-defg-hij", req, "dev");
        assertNotNull(res.getResponse());
        assertTrue(res.getResponse().contains("How do I handle None inputs?"));
        assertTrue(res.getResponse().contains("python"));
    }

    @Test
    void testExtractScore_ParsesDecimalAndIntegerRatings() {
        assertEquals(9, openAIService.extractScore("#### Overall Score: 8.5 / 10\nGood work."));
        assertEquals(7, openAIService.extractScore("1. OVERALL RATING: 7/10"));
        assertEquals(10, openAIService.extractScore("Overall Rating: 12 / 10"));
        assertNull(openAIService.extractScore("No rating present in this report."));
    }
}
